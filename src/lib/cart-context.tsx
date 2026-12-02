import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { ProduceListing } from "./api";

export type CartItem = {
  listing: ProduceListing;
  quantity: number;
};

type CartCtx = {
  items: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  graderOpen: boolean;
  setGraderOpen: (open: boolean) => void;
  addItem: (listing: ProduceListing, qty?: number) => void;
  updateQty: (listingId: number, qty: number) => void;
  removeItem: (listingId: number) => void;
  clearCart: () => void;
  totalItems: number;
  farmerSubtotal: number;
  platformFee: number;
  grandTotal: number;
  mandiRetailTotal: number;
};

const CartContext = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [graderOpen, setGraderOpen] = useState(false);

  const value = useMemo<CartCtx>(() => {
    const addItem = (listing: ProduceListing, qty = 5) => {
      const safeQty = Math.min(listing.quantity_kg, Math.max(1, qty));
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.listing.id === listing.id);
        if (idx >= 0) {
          const copy = [...prev];
          const nextQty = Math.min(listing.quantity_kg, copy[idx].quantity + safeQty);
          copy[idx] = { listing, quantity: nextQty };
          return copy;
        }
        return [...prev, { listing, quantity: safeQty }];
      });
    };

    const updateQty = (listingId: number, qty: number) => {
      if (qty <= 0) {
        setItems((prev) => prev.filter((i) => i.listing.id !== listingId));
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.listing.id === listingId
            ? { ...i, quantity: Math.min(i.listing.quantity_kg, qty) }
            : i,
        ),
      );
    };

    const removeItem = (listingId: number) => {
      setItems((prev) => prev.filter((i) => i.listing.id !== listingId));
    };

    const clearCart = () => setItems([]);

    const farmerSubtotal = Number(
      items.reduce((sum, i) => sum + i.listing.price_per_kg * i.quantity, 0).toFixed(2),
    );
    const platformFee = Number((farmerSubtotal * 0.05).toFixed(2));
    const grandTotal = Number((farmerSubtotal + platformFee).toFixed(2));
    const mandiRetailTotal = Number(
      items.reduce((sum, i) => sum + i.listing.mandi_benchmark_per_kg * i.quantity, 0).toFixed(2),
    );

    return {
      items,
      drawerOpen,
      setDrawerOpen,
      graderOpen,
      setGraderOpen,
      addItem,
      updateQty,
      removeItem,
      clearCart,
      totalItems: items.length,
      farmerSubtotal,
      platformFee,
      grandTotal,
      mandiRetailTotal,
    };
  }, [items, drawerOpen, graderOpen]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
