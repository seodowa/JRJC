export const CAR_STATUS_AVAILABLE_ID = 1;
export const CAR_STATUS_TRAVELING_ID = 2;
export const CAR_STATUS_IN_MAINTENANCE_ID = 3;

export function isCarAvailable(
  statusId?: number | null,
  status?: { id?: number | null } | null
): boolean {
  return (status?.id ?? statusId ?? null) === CAR_STATUS_AVAILABLE_ID;
}
