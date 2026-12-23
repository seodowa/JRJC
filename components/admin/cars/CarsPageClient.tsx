"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { motion, AnimatePresence } from "framer-motion";
import { Car, CarStatus } from "@/types";
import CarsSidebar from "@/components/admin/cars/CarsSidebar";
import ViewToggle from "@/components/admin/cars/ViewToggle";
import CarGridView from "@/components/admin/cars/CarGridView";
import CarListView from "@/components/admin/cars/CarListView";
import SearchBar from "@/components/SearchBar";
import { useState, useEffect, useRef } from "react";
import AddEditCarModal from "@/components/admin/cars/AddEditCarModal";
import { fetchManufacturers, fetchTransmissionTypes, fetchFuelTypes, fetchLocations } from '@/lib/supabase/queries/client/fetchDropdownData';

interface CarsPageClientProps {
  cars: Car[];
  carStatuses: CarStatus[];
  view: 'list' | 'grid';
  search: string;
}

const CarsPageClient: React.FC<CarsPageClientProps> = ({ cars, carStatuses, view, search }) => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [carToEdit, setCarToEdit] = useState<Car | null>(null);
  const [dropdownData, setDropdownData] = useState({
    brands: [] as string[],
    transmissionTypes: [] as string[],
    fuelTypes: [] as string[],
    locations: [] as string[],
  });

  const hasLoadedDropdowns = useRef(false);

  useEffect(() => {
    if (!isModalOpen || hasLoadedDropdowns.current) return;
    hasLoadedDropdowns.current = true;
    const loadDropdownData = async () => {
      try {
        const [brands, transmissionTypes, fuelTypes, locations] = await Promise.all([
          fetchManufacturers(),
          fetchTransmissionTypes(),
          fetchFuelTypes(),
          fetchLocations(),
        ]);
        setDropdownData({ brands, transmissionTypes, fuelTypes, locations });
      } catch (err) {
        hasLoadedDropdowns.current = false;
        console.error("Failed to load car dropdown data:", err);
      }
    };
    loadDropdownData();
  }, [isModalOpen]);

  // Force grid view on mobile
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768 && view === 'list') {
        const params = new URLSearchParams(searchParams);
        params.set('view', 'grid');
        router.replace(`${pathname}?${params.toString()}`);
      }
    };

    // Check on mount
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [view, pathname, router, searchParams]);

  const handleSearch = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams);
    if (term) {
      params.set('q', term);
    } else {
      params.delete('q');
    }
    router.replace(`${pathname}?${params.toString()}`);
  }, 800);

  const handleViewChange = (newView: 'list' | 'grid') => {
    const params = new URLSearchParams(searchParams);
    params.set('view', newView);
    router.replace(`${pathname}?${params.toString()}`);
  };

  const handleOpenAddModal = () => {
    setCarToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (car: Car) => {
    setCarToEdit(car);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCarToEdit(null);
  };

  // Matches the visual style of the white container in the 2nd picture
  const cardBaseStyle = "bg-surface rounded-md border border-line";

  return (
    <>
      <AddEditCarModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        carToEdit={carToEdit}
        brands={dropdownData.brands}
        transmissionTypes={dropdownData.transmissionTypes}
        fuelTypes={dropdownData.fuelTypes}
        locations={dropdownData.locations}
      />
      
      {/* Reduced gap from gap-6 to gap-4 for tighter layout */}
      <main className="relative flex flex-col md:flex-row gap-4 h-auto md:h-full">
        
        {/* List View Sidebar - Only visible in List View */}
        <AnimatePresence>
          {view === 'list' && (
            <motion.div
              // Reduced width from w-[320px] to w-[260px] to give more space to the list
              // ADDED: hidden md:flex to prevent flash on mobile
              className={`hidden md:flex relative md:w-[260px] flex-shrink-0 p-6 ${cardBaseStyle} flex-col max-h-[40vh] md:max-h-none`}
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <h2 className="mb-6 flex-shrink-0 text-3xl leading-none font-normal tracking-[-0.03em]">Cars</h2>
              
              {/* Scrollable Sidebar Content */}
              <div className="flex-1 overflow-y-auto pb-20 custom-scrollbar">
                <CarsSidebar cars={cars} onAddNewCar={handleOpenAddModal} />
              </div>
              
              {/* Toggle in Sidebar for List View */}
              <div className="hidden md:block absolute bottom-6 left-1/2 -translate-x-1/2 z-10">
                <ViewToggle view={view} setView={handleViewChange} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <div className="flex-1 md:h-full h-auto min-h-0">
          <div className={`relative md:h-full h-auto flex flex-col ${cardBaseStyle} md:overflow-hidden`}>
            
            {/* Header Section (Both Views) - Now visible in List View too if desired, or kept specific to Grid */}
            <motion.div 
                className="flex items-center justify-between mb-6 flex-shrink-0 px-6 pt-6"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
            >
                {/* Only show title here if in Grid view, otherwise it's in the sidebar */}
                <h2 className="text-4xl leading-none font-normal tracking-[-0.03em]">
                    {view === 'grid' ? 'Cars' : ''}
                </h2>
                
                <div className="flex items-center gap-3 w-full max-w-md justify-end">
                    <div className="w-full">
                        <SearchBar
                            placeholder="Find a car"
                            onChange={(e) => handleSearch(e.target.value)}
                            className="w-full"
                        />
                    </div>
                </div>
            </motion.div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto pr-2 -mr-2 custom-scrollbar pb-24">
              <AnimatePresence mode="wait">
                  <motion.div
                      key={`${view}-${search}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                  >
                      {view === 'list' ? (
                        <CarListView 
                            cars={cars} 
                            onEditCar={handleOpenEditModal} 
                            carStatuses={carStatuses} 
                        />
                      ) : (
                        <CarGridView 
                            cars={cars} 
                            onAddNewCar={handleOpenAddModal} 
                            onEditCar={handleOpenEditModal} 
                            carStatuses={carStatuses} 
                        />
                      )}
                  </motion.div>
              </AnimatePresence>
            </div>

            {/* Floating Toggle for Grid View */}
            {view === 'grid' && (
                <motion.div
                    className="hidden md:block absolute bottom-6 left-1/2 -translate-x-1/2 z-10"
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                >
                    {/* FIX: Removed backdrop-blur-sm and bg-white/80, replaced with solid bg-white */}
                    <div className="rounded-md border border-line bg-surface p-1 shadow-lg">
                        <ViewToggle view={view} setView={handleViewChange} />
                    </div>
                </motion.div>
            )}
          </div>
        </div>
      </main>
    </>
  );
};

export default CarsPageClient;