import { useDispatch, useSelector, useStore } from 'react-redux';
import type {
  AppDispatch,
  AppStore,
  RootState,
} from '../../store/merchantStore/store';

export { useBalance } from './useBalance';
export { usePayouts } from './usePayouts';
export { useTransactions } from './useTransactions';
export { useMerchantInfo } from './useMerchantInfo';

// Use throughout your app instead of plain `useDispatch` and `useSelector`
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();
