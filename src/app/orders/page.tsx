import type { Metadata } from "next";
import { OrdersManager } from "@/components/OrdersManager";

export const metadata: Metadata = { title: "Orders" };

export default function Orders() {
  return <OrdersManager />;
}
