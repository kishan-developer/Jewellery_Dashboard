"use client";

import { useMemo } from "react";
import type { Order, OrderStatus } from "@/lib/analytics";
import { useAuthSession } from "@/lib/apiClient";
import { formatDate, formatPrice } from "@/lib/format";
import { useGetOrdersQuery } from "@/store/api/dashboardApi";
import { StatusBadge } from "./ui";

type Row = {
  id: string;
  date: string;
  customerName: string;
  city: string;
  itemsSummary: string;
  status: OrderStatus;
  total: number;
};

const VALID_STATUSES = new Set<OrderStatus>(["Delivered", "Shipped", "Processing", "Cancelled", "Returned"]);

function toStatus(raw: unknown): OrderStatus {
  const s = String(raw ?? "Processing") as OrderStatus;
  return VALID_STATUSES.has(s) ? s : "Processing";
}

export function OrdersTable({ orders }: { orders: Order[] }) {
  const auth = useAuthSession();
  const { data: liveOrdersData } = useGetOrdersQuery(`?limit=${Math.max(10, orders.length)}`, {
    skip: !auth,
  });

  const rows: Row[] = useMemo(() => {
    const liveItems = auth ? liveOrdersData?.items : undefined;
    if (liveItems?.length) {
      return liveItems.map((o) => {
        const lines = Array.isArray(o.lines)
          ? (o.lines as Record<string, unknown>[])
          : Array.isArray(o.items)
            ? (o.items as Record<string, unknown>[])
            : [];
        return {
          id: String(o.invoiceNumber ?? o.orderNumber ?? o._id),
          date: String(o.createdAt ?? "").slice(0, 10),
          customerName: String(o.customerName ?? "Customer"),
          city: String(o.customerCity ?? "Online"),
          itemsSummary:
            lines
              .map((i) => `${String(i.name ?? "Jewellery")}${Number(i.quantity ?? 1) > 1 ? ` × ${i.quantity}` : ""}`)
              .join(", ") || "Jewellery",
          status: toStatus(o.status),
          total: Number(o.grandTotal ?? o.total ?? 0),
        };
      });
    }

    return orders.map((order) => ({
      id: order.id,
      date: order.date,
      customerName: order.customer.name,
      city: order.customer.city,
      itemsSummary: order.lines
        .map((line) => `${line.product.name}${line.quantity > 1 ? ` × ${line.quantity}` : ""}`)
        .join(", "),
      status: order.status,
      total: order.total,
    }));
  }, [auth, liveOrdersData, orders]);

  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Date</th>
            <th>Customer</th>
            <th>Items</th>
            <th>Status</th>
            <th className="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((order) => (
            <tr key={order.id}>
              <td className="font-semibold text-primary-dark">{order.id}</td>
              <td className="text-muted">{formatDate(order.date)}</td>
              <td>
                {order.customerName}
                <span className="ml-2 text-xs text-muted">{order.city}</span>
              </td>
              <td className="text-muted">{order.itemsSummary}</td>
              <td>
                <StatusBadge status={order.status} />
              </td>
              <td className="text-right font-semibold">{formatPrice(order.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
