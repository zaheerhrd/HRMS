import React from 'react';
import { FuelAllowanceManagementView } from './FuelAllowanceManagementView.tsx';

export interface FuelAllowanceViewProps {
  fuelData?: any;
  loading?: boolean;
  onRefresh?: () => void;
  initialTab?: 'dashboard' | 'allocations' | 'rates' | 'calculate' | 'history' | 'reports' | 'settings';
}

/**
 * FuelAllowanceView - Backward-compatible wrapper delegating to the complete
 * 7-tab FuelAllowanceManagementView suite under Benefits Administration.
 */
export const FuelAllowanceView: React.FC<FuelAllowanceViewProps> = (props) => {
  return <FuelAllowanceManagementView initialTab={props.initialTab} />;
};

export { FuelAllowanceManagementView };
export default FuelAllowanceManagementView;
