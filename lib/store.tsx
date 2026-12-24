"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ProductSummary } from "./types";

const CART_KEY = "sangam-cart-v1";

export type CartLine = {
  slug: string;
  sku: string;
  name: string;
  categoryName: string;
  price: number;
  image: string | null;
  stock: number;
  quantity: number;
};

export type EnquiryKind = "price" | "similar" | "general" | "custom";

export type EnquiryProduct = Pick<ProductSummary, "slug" | "name" | "skus" | "image">;

export type Enquiry = { kind: EnquiryKind; product?: EnquiryProduct };

export type Toast = {
  id: number;
  title: string;
  detail?: string;
  image?: string | null;
  action?: { label: string; onClick: () => void };
};

type StoreValue = {
  hydrated: boolean;
  cart: CartLine[];
  cartCount: number;
  subtotal: number;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  /** Returns false when the item can't be added (sold out / on request / at stock limit). */
  addToCart: (product: ProductSummary, quantity?: number) => boolean;
  removeFromCart: (slug: string) => void;
  updateQuantity: (slug: string, delta: number) => void;
  clearCart: () => void;
  enquiry: Enquiry | null;
  openEnquiry: (enquiry: Enquiry) => void;
  closeEnquiry: () => void;
  toasts: Toast[];
  pushToast: (toast: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
};

const StoreContext = createContext<StoreValue | null>(null);

/** A saved bag, or an empty one when it can't be read. */
function parseCart(saved: string | null): CartLine[] {
  try {
    const lines: unknown = JSON.parse(saved ?? "[]");
    return Array.isArray(lines) ? (lines as CartLine[]).filter((l) => typeof l?.slug === "string" && Number.isInteger(l.quantity) && l.quantity > 0) : [];
  } catch {
    return [];
  }
}

/** Lines with today's name, price and stock. Pieces that sold out or were removed drop out. */
function withLiveDetails(lines: CartLine[], live: Map<string, ProductSummary>): CartLine[] {
  return lines.flatMap((line) => {
    const p = live.get(line.slug);
    if (!p || p.price === null || p.stock < 1) return [];
    return [{ ...line, sku: p.skus[0] ?? line.sku, name: p.name, price: p.price, image: p.image, stock: p.stock, quantity: Math.min(line.quantity, p.stock) }];
  });
}

export function StoreProvider({ products, children }: { products: ProductSummary[]; children: ReactNode }) {
  const live = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const [hydrated, setHydrated] = useState(false);
  const [lines, setCart] = useState<CartLine[]>([]);
  const cart = useMemo(() => withLiveDetails(lines, live), [lines, live]);
  const [isCartOpen, setCartOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_KEY);
      // Hydrating from an external store (localStorage) after mount, so SSR markup matches.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setCart(parseCart(saved));
    } catch {
      /* storage is turned off */
    }
    setHydrated(true);
    /* Keeps the bag the same in every open tab. */
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY) setCart(parseCart(event.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* storage full or disabled */
    }
  }, [cart, hydrated]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<Toast, "id">) => {
      toastId.current += 1;
      const id = toastId.current;
      setToasts((current) => [...current.slice(-2), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast],
  );

  const addToCart = useCallback((product: ProductSummary, quantity = 1) => {
    if (product.price === null || product.status !== "available") return false;
    const price = product.price;
    const existing = cart.find((l) => l.slug === product.slug);
    const room = product.stock - (existing?.quantity ?? 0);
    if (room <= 0) return false;
    const add = Math.min(room, quantity);
    setCart((saved) => {
      const current = withLiveDetails(saved, live);
      const line = current.find((l) => l.slug === product.slug);
      if (line) {
        return current.map((l) =>
          l.slug === product.slug ? { ...l, quantity: l.quantity + add } : l,
        );
      }
      return [
        ...current,
        {
          slug: product.slug,
          sku: product.skus[0],
          name: product.name,
          categoryName: product.categoryName,
          price,
          image: product.image,
          stock: product.stock,
          quantity: add,
        },
      ];
    });
    return true;
  }, [cart, live]);

  const value = useMemo<StoreValue>(
    () => ({
      hydrated,
      cart,
      cartCount: cart.reduce((sum, l) => sum + l.quantity, 0),
      subtotal: cart.reduce((sum, l) => sum + l.quantity * l.price, 0),
      isCartOpen,
      setCartOpen,
      isSearchOpen,
      setSearchOpen,
      addToCart,
      removeFromCart(slug) {
        setCart((current) => current.filter((l) => l.slug !== slug));
      },
      updateQuantity(slug, delta) {
        /* Starts from what the shopper sees, which may be less than what was saved. */
        setCart((saved) =>
          withLiveDetails(saved, live)
            .map((l) => (l.slug === slug ? { ...l, quantity: Math.min(l.stock, Math.max(0, l.quantity + delta)) } : l))
            .filter((l) => l.quantity > 0),
        );
      },
      clearCart() {
        setCart([]);
      },
      enquiry,
      openEnquiry: setEnquiry,
      closeEnquiry() {
        setEnquiry(null);
      },
      toasts,
      pushToast,
      dismissToast,
    }),
    [hydrated, cart, live, isCartOpen, isSearchOpen, addToCart, enquiry, toasts, pushToast, dismissToast],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside StoreProvider");
  return context;
}
