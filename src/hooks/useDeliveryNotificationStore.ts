import { create } from "zustand";

export interface DeliveryNotificationItem {
  id: string;
  orderId: string;
  orderNumber: number;
  clientName: string;
  driverName: string;
  paymentMethod: string;
  totalAmount: number;
  closedAt: string;
  read: boolean;
}

interface DeliveryNotificationStore {
  notifications: DeliveryNotificationItem[];
  locallyClosedOrderIds: string[];
  markLocallyClosed: (orderId: string) => void;
  addNotification: (item: Omit<DeliveryNotificationItem, "id" | "read">) => void;
  markAllAsRead: () => void;
  clearAll: () => void;
}

export const useDeliveryNotificationStore = create<DeliveryNotificationStore>((set) => ({
  notifications: [],
  locallyClosedOrderIds: [],
  markLocallyClosed: (orderId) =>
    set((state) => ({
      locallyClosedOrderIds: state.locallyClosedOrderIds.includes(orderId)
        ? state.locallyClosedOrderIds
        : [...state.locallyClosedOrderIds, orderId],
    })),
  addNotification: (item) =>
    set((state) => {
      if (state.notifications.some((n) => n.orderId === item.orderId)) {
        return state;
      }
      const next: DeliveryNotificationItem = {
        ...item,
        id: `${item.orderId}-${Date.now()}`,
        read: false,
      };
      return {
        notifications: [next, ...state.notifications].slice(0, 30),
      };
    }),
  markAllAsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    })),
  clearAll: () => set({ notifications: [] }),
}));
