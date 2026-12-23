'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { TAdminBooking } from '@/types/adminBooking';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDebouncedCallback } from 'use-debounce';
// Import service functions
import { 
  approveBookingsService, 
  declineBookingsService, 
  cancelBookingsService, 
  startBookingsService,
  finishBookingsService,
  extendBookingService
} from '@/app/services/bookingService'; 
import BookingsTableView from './BookingsTableView';
import BookingsHeader from './BookingsHeader';
import BookingDetailsModal from './BookingDetailsModal'; 
import OngoingBookingModal from './OngoingBookingModal'; 
import ConfirmationModal from '@/components/ConfirmationModal'; // Import ConfirmationModal

const ExtendBookingModal = dynamic(() => import('./ExtendBookingModal'), { ssr: false });
import { SpecificBookingDetails } from '@/types/adminBooking';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { useToast } from "@/components/toast/use-toast";
import { buttonClass } from "@/components/ui/button";

type BookingsPageClientProps = {
  bookings: TAdminBooking[];
  totalCount: number;
  page: number;
  pageSize: number;
  activeStatus: string;
  view: string;
  bookingStatuses: string[];
};

const BookingsPageClient = ({
  bookings,
  totalCount,
  page,
  pageSize,
  activeStatus,
  view,
  bookingStatuses: initialStatuses,
}: BookingsPageClientProps) => {
  const [selectedBookings, setSelectedBookings] = useState<string[]>([]);
  const activeTab = view === 'history' ? 'All' : (activeStatus || 'All');
  const [bookingStatuses, setBookingStatuses] = useState<string[]>(['All']);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Details Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isOngoingModalOpen, setIsOngoingModalOpen] = useState(false); 
  const [selectedBookingIdForModal, setSelectedBookingIdForModal] = useState<string | null>(null);
  const [modalBookingDetails, setModalBookingDetails] = useState<SpecificBookingDetails | null>(null);
  const [isModalLoading, setIsModalLoading] = useState(false);

  // Header Extend Modal State
  const [isHeaderExtendOpen, setIsHeaderExtendOpen] = useState(false); 
  const [headerExtendBooking, setHeaderExtendBooking] = useState<SpecificBookingDetails | null>(null); 

  // Confirmation Modal State
  const [confirmationState, setConfirmationState] = useState<{
    isOpen: boolean;
    actionName: string;
    idsToProcess: string[];
    serviceFn: ((ids: string[]) => Promise<any[]>) | null;
  }>({
    isOpen: false,
    actionName: '',
    idsToProcess: [],
    serviceFn: null,
  });

  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace, refresh } = useRouter();
  const { toast } = useToast(); 

  // Initialize Statuses
  useEffect(() => {
    if (!initialStatuses) return;
    let statuses = initialStatuses;
    if (view !== 'history') {
      statuses = statuses.filter((s: string) => s !== 'Completed');
    } else {
      statuses = ['All', 'Completed'];
    }
    setBookingStatuses(['All', ...statuses.filter(s => s !== 'All')]);
  }, [initialStatuses, view]);

  // Clear selected bookings when activeTab or page changes
  useEffect(() => {
    setSelectedBookings([]);
  }, [activeTab, view, page]);

  // Search Handler
  const handleSearch = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams);
    if (term) {
      params.set('query', term);
    } else {
      params.delete('query');
    }
    params.delete('page');
    replace(`${pathname}?${params.toString()}`);
  }, 300);

  const handleTabChange = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    if (tab && tab !== 'All') {
      params.set('status', tab);
    } else {
      params.delete('status');
    }
    params.delete('page');
    replace(`${pathname}?${params.toString()}`);
  };

  const handlePageChange = (nextPage: number) => {
    const params = new URLSearchParams(searchParams);
    if (nextPage > 1) {
      params.set('page', String(nextPage));
    } else {
      params.delete('page');
    }
    replace(`${pathname}?${params.toString()}`);
  };

  const filteredBookings = bookings;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, page * pageSize);

  // Selection Logic
  const isAllSelected = useMemo(() => {
    const allFilteredBookingIds = filteredBookings.map((booking) => booking.bookingId);
    if (allFilteredBookingIds.length === 0) return false;
    return selectedBookings.length === allFilteredBookingIds.length && selectedBookings.every(id => allFilteredBookingIds.includes(id));
  }, [selectedBookings, filteredBookings]);

  const handleSelectAll = () => {
    const allFilteredBookingIds = filteredBookings.map((booking) => booking.bookingId);
    if (isAllSelected) {
      setSelectedBookings([]);
    } else {
      setSelectedBookings(allFilteredBookingIds);
    }
  };

  // Check if extend should be disabled
  const isExtendDisabled = useMemo(() => {
      if (selectedBookings.length !== 1) return true;
      const selectedId = selectedBookings[0];
      const booking = bookings.find(b => b.bookingId === selectedId);
      return !booking || !!booking.dateReturned;
  }, [selectedBookings, bookings]);

  // --- GENERIC ACTION PROCESSOR ---
  const processAction = (
    actionName: string, 
    serviceFn: (ids: string[]) => Promise<any[]>,
    idsToProcess: string[] = selectedBookings
  ) => {
    const validIds = idsToProcess.filter(id => id && id.trim() !== '');

    if (validIds.length === 0) {
      toast({ 
        title: "No Selection", 
        description: `Please select at least one booking to ${actionName}.`, 
        variant: "destructive" 
      });
      return; 
    }

    // Open Confirmation Modal instead of native confirm
    setConfirmationState({
      isOpen: true,
      actionName,
      idsToProcess: validIds,
      serviceFn,
    });
  };

  // Execute the action after confirmation
  const executeConfirmAction = async () => {
    const { actionName, serviceFn, idsToProcess } = confirmationState;
    if (!serviceFn) return;

    setIsProcessing(true);

    try {
      const results = await serviceFn(idsToProcess);
      
      if (!results || results.length === 0) {
        toast({ title: "No Changes", description: "No bookings were processed.", variant: "default" });
        return;
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;

      if (failCount === 0 && successCount > 0) {
        toast({ title: "Success", description: `Selected bookings have been successfully ${actionName}ed.`, variant: "default" });
      } else if (successCount === 0 && failCount === 0) {
        toast({ title: "No Operation", description: "No changes were made.", variant: "default" });
      } else {
        toast({ title: "Warning", description: `Action completed with issues: ${successCount} successful, ${failCount} failed.`, variant: "destructive" });
      }
      
      setSelectedBookings([]); 
      refresh(); 
      setIsModalOpen(false); // Close details modal if open
      setConfirmationState(prev => ({ ...prev, isOpen: false })); // Close confirmation modal

    } catch (error) {
      console.error(`Critical error during ${actionName}:`, error);
      toast({ title: "Error", description: "An unexpected error occurred.", variant: "destructive" });
      setConfirmationState(prev => ({ ...prev, isOpen: false }));
    } finally {
      setIsProcessing(false);
    }
  };

  // --- 2. EXTEND HANDLER (Specific for single booking extension) ---
  const handleExtendAction = async (bookingId: string, newEndDate: string) => {
    if (!bookingId || !newEndDate) {
        toast({ title: "Error", description: "Invalid booking ID or date.", variant: "destructive" });
        return;
    }

    setIsProcessing(true);
    try {
        const result = await extendBookingService(bookingId, newEndDate);
        
        if (result && result.success) {
            toast({ title: "Success", description: "Booking extended successfully.", variant: "default" });
            refresh();
            setIsModalOpen(false);
            setIsHeaderExtendOpen(false); 
            setHeaderExtendBooking(null); 
        } else {
            toast({ title: "Error", description: result?.error || "Failed to extend booking", variant: "destructive" });
        }
    } catch (error) {
        toast({ title: "Error", description: "An unexpected error occurred.", variant: "destructive" });
    } finally {
        setIsProcessing(false);
    }
  };

  // --- ACTION HANDLERS (Header) ---
  const handleApprove = () => processAction("approve", approveBookingsService);
  const handleDecline = () => processAction("decline", declineBookingsService);
  const handleCancel = () => processAction("cancel", cancelBookingsService);
  const handleStart = () => processAction("start", startBookingsService);
  
  // Updated Handle Extend Header
  const handleExtendHeader = async () => { 
    if (selectedBookings.length === 0) {
      toast({ 
        title: "No Selection", 
        description: "Please select a booking to extend.", 
        variant: "destructive" 
      });
      return;
    }

    if (selectedBookings.length > 1) {
      toast({ 
        title: "Too Many Selected", 
        description: "Please select only one booking to extend.", 
        variant: "destructive" 
      });
      return;
    }

    // Process single selection
    const bookingId = selectedBookings[0];
    setIsProcessing(true); 
    
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch booking details');
      }
      const details: SpecificBookingDetails = await response.json();
      setHeaderExtendBooking(details);
      setIsHeaderExtendOpen(true);
    } catch (error) {
      console.error("Failed to fetch booking for extension:", error);
      toast({ title: "Error", description: "Failed to load booking details.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  // --- MODAL FUNCTIONS ---
  const handleOpenModal = useCallback(async (bookingId: string) => {
    setIsModalLoading(true);
    setSelectedBookingIdForModal(bookingId);
    setModalBookingDetails(null); 

    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch booking details');
      }
      const details: SpecificBookingDetails = await response.json();
      setModalBookingDetails(details);

      // Logic to determine which modal to open based on status
      if (details.Booking_Status?.Name === 'Ongoing') {
        setIsOngoingModalOpen(true);
        setIsModalOpen(false); 
      } else {
        setIsModalOpen(true);
        setIsOngoingModalOpen(false); 
      }

    } catch (error) {
      console.error("Failed to fetch booking details for modal:", error);
      toast({ title: "Error", description: "Failed to load booking details.", variant: "destructive" });
      setIsModalOpen(false); 
      setIsOngoingModalOpen(false); 
    } finally {
      setIsModalLoading(false);
    }
  }, [toast]);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setIsOngoingModalOpen(false);
    setSelectedBookingIdForModal(null);
    setModalBookingDetails(null);
  };

  const handleModalSuccess = () => {
    handleCloseModal();
    refresh();
  };

  // --- MODAL ACTION HANDLERS ---
  const handleModalApprove = () => selectedBookingIdForModal && processAction("approve", approveBookingsService, [selectedBookingIdForModal]);
  const handleModalDecline = () => selectedBookingIdForModal && processAction("decline", declineBookingsService, [selectedBookingIdForModal]);
  const handleModalCancel = () => selectedBookingIdForModal && processAction("cancel", cancelBookingsService, [selectedBookingIdForModal]);
  const handleModalStart = () => selectedBookingIdForModal && processAction("start", startBookingsService, [selectedBookingIdForModal]);
  
  const handleModalExtend = (bookingId: string, newEndDate: string) => handleExtendAction(bookingId, newEndDate);

  return (
    <div className="relative flex h-full flex-col">
      <BookingsHeader
        view={view}
        onSearch={handleSearch}
        onSelectAll={handleSelectAll}
        isAllSelected={isAllSelected}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        bookingStatuses={bookingStatuses}
        showCheckboxes={view !== 'history' && activeTab !== 'All'}
        onApprove={handleApprove}
        onDecline={handleDecline}
        onCancel={handleCancel}
        onStart={handleStart}
        onExtend={handleExtendHeader}
        isExtendDisabled={isExtendDisabled} 
      />
      
      {/* Loading Overlay */}
      {isProcessing && !isModalOpen && !isHeaderExtendOpen && !isOngoingModalOpen && !confirmationState.isOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-paper/70">
           <div className="flex flex-col items-center rounded-md bg-surface p-6 shadow-xl">
              <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-forest"></div>
              <p className="text-ink-2">Processing…</p>
           </div>
        </div>
      )}

      <div className="flex-grow overflow-y-auto">
        <BookingsTableView
          bookings={filteredBookings}
          selectedBookings={selectedBookings}
          setSelectedBookings={setSelectedBookings}
          showCheckboxes={view !== 'history' && activeTab !== 'All'}
          onRowClick={handleOpenModal}
        />
      </div>

      {totalCount > pageSize && (
        <nav
          aria-label="Bookings pagination"
          className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="num text-xs text-ink-2">
            Showing {rangeStart}–{rangeEnd} of {totalCount}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePageChange(page - 1)}
              disabled={page <= 1}
              className={buttonClass("secondary", "sm", "min-h-11 px-4 disabled:opacity-50")}
            >
              Previous
            </button>
            <span className="num px-2 text-xs text-ink-2">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => handlePageChange(page + 1)}
              disabled={page >= totalPages}
              className={buttonClass("secondary", "sm", "min-h-11 px-4 disabled:opacity-50")}
            >
              Next
            </button>
          </div>
        </nav>
      )}

      {/* Booking Details Modal */}
      <BookingDetailsModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        booking={modalBookingDetails}
        onApprove={handleModalApprove}
        onDecline={handleModalDecline}
        onCancel={handleModalCancel}
        onStart={handleModalStart}
        onExtend={handleModalExtend} 
        isProcessing={isProcessing || isModalLoading}
      />

      {/* Ongoing Booking Modal */}
      <OngoingBookingModal
        isOpen={isOngoingModalOpen}
        onClose={handleCloseModal}
        booking={modalBookingDetails}
        onSuccess={handleModalSuccess} 
        onExtend={handleModalExtend} 
      />

      {/* Standalone Extend Modal */}
      {isHeaderExtendOpen && headerExtendBooking && ( 
        <ExtendBookingModal 
          isOpen={isHeaderExtendOpen}
          onClose={() => {
            setIsHeaderExtendOpen(false);
            setHeaderExtendBooking(null);
          }}
          booking={headerExtendBooking}
          onConfirm={handleExtendAction}
        />
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmationState.isOpen}
        onClose={() => setConfirmationState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={executeConfirmAction}
        title={`Confirm ${confirmationState.actionName.charAt(0).toUpperCase() + confirmationState.actionName.slice(1)}`}
        message={`Are you sure you want to ${confirmationState.actionName.toUpperCase()} ${confirmationState.idsToProcess.length} booking(s)?`}
        confirmButtonText={`Yes, ${confirmationState.actionName.charAt(0).toUpperCase() + confirmationState.actionName.slice(1)}`}
        cancelButtonText="Cancel"
        isLoading={isProcessing}
        loadingText={
          confirmationState.actionName === 'approve' ? 'Approving...' :
          confirmationState.actionName === 'decline' ? 'Declining...' :
          confirmationState.actionName === 'cancel' ? 'Cancelling...' :
          confirmationState.actionName === 'start' ? 'Starting...' :
          'Processing...'
        }
      />

      {/* Loading Spinner for Modal Content Fetching */}
      {(isModalOpen || isOngoingModalOpen) && isModalLoading && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/30">
          <LoadingSpinner />
        </div>
      )}
    </div>
  );
};

export default BookingsPageClient;