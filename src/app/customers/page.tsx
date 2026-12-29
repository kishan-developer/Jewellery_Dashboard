"use client";

import { useEffect, useState } from "react";
import { BarList } from "@/components/charts";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { analyticsApi, useAuthSession, usersApi } from "@/lib/apiClient";
import { formatCompact, formatDate, formatNumber, formatPercent, formatPrice } from "@/lib/format";

type CustomerSummaryRow = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  city: string;
  orders: number;
  lastOrderAt?: string;
  spent: number;
};

type CityRevenueRow = {
  label: string;
  value: number;
  note?: string;
};

export default function Customers() {
  const auth = useAuthSession();
  const [customers, setCustomers] = useState<CustomerSummaryRow[]>([]);
  const [cities, setCities] = useState<CityRevenueRow[]>([]);
  const [totalAccountCount, setTotalAccountCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
      })
      .then(() =>
        Promise.all([
          analyticsApi.customers().catch(() => null),
          usersApi.list("?limit=100").catch(() => null),
        ]),
      )
      .then(([custAnalytics, usersRes]) => {
        if (!active) return;

        const analyticsCustomers = Array.isArray((custAnalytics as Record<string, unknown> | null)?.customers)
          ? ((custAnalytics as Record<string, unknown>).customers as Record<string, unknown>[])
          : [];
        const analyticsCities = Array.isArray((custAnalytics as Record<string, unknown> | null)?.cities)
          ? ((custAnalytics as Record<string, unknown>).cities as Record<string, unknown>[])
          : [];

        const rawUsers = Array.isArray(usersRes?.items) ? usersRes.items : [];
        const customerAccounts = rawUsers.filter((u) => {
          const roleObj = u.role as Record<string, unknown> | string | null;
          const rName = typeof roleObj === "string" ? roleObj : String(roleObj?.name ?? "");
          return rName.toLowerCase() === "customer";
        });
        setTotalAccountCount(customerAccounts.length);

        const merged = new Map<string, CustomerSummaryRow>();
        for (const c of analyticsCustomers) {
          const name = String(c.name ?? "Customer");
          const city = String(c.city ?? "India");
          const key = name.toLowerCase();
          merged.set(key, {
            id: key,
            name,
            city,
            orders: Number(c.orders ?? 0),
            lastOrderAt: c.lastOrderAt ? String(c.lastOrderAt) : undefined,
            spent: Number(c.spent ?? 0),
          });
        }

        for (const u of customerAccounts) {
          const name = String(u.name ?? "Customer");
          const key = name.toLowerCase();
          const prev = merged.get(key);
          if (prev) {
            prev.email = u.email ? String(u.email) : prev.email;
            prev.phone = u.phone ? String(u.phone) : prev.phone;
          } else {
            merged.set(key, {
              id: String(u._id ?? key),
              name,
              email: u.email ? String(u.email) : undefined,
              phone: u.phone ? String(u.phone) : undefined,
              city: String(u.city ?? "India"),
              orders: 0,
              lastOrderAt: u.createdAt ? String(u.createdAt) : undefined,
              spent: 0,
            });
          }
        }

        setCustomers(Array.from(merged.values()).sort((a, b) => b.spent - a.spent));
        setCities(
          analyticsCities.map((c) => ({
            label: String(c.city ?? "Other"),
            value: Number(c.revenue ?? 0),
            note: c.orders ? `${c.orders} orders` : undefined,
          })),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [auth]);

  const buyers = customers.filter((c) => c.orders > 0);
  const repeat = buyers.filter((c) => c.orders > 1).length;
  const totalRevenue = buyers.reduce((sum, c) => sum + c.spent, 0);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Customer accounts and order spend from MongoDB"
        badge={loading ? "Syncing…" : `${customers.length} customers`}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Customers"
          value={formatNumber(customers.length)}
          hint={`${totalAccountCount} registered account${totalAccountCount === 1 ? "" : "s"}`}
        />
        <StatCard
          label="Repeat buyers"
          value={buyers.length > 0 ? formatPercent(repeat / buyers.length, 0) : "0%"}
          hint={`${repeat} ordered more than once`}
        />
        <StatCard
          label="Revenue per buyer"
          value={buyers.length > 0 ? formatCompact(totalRevenue / buyers.length) : formatPrice(0)}
          hint={`across ${buyers.length} paying buyer${buyers.length === 1 ? "" : "s"}`}
        />
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h2 className="card-title mb-3">Customers by spend</h2>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>City</th>
                  <th className="text-right">Orders</th>
                  <th>Last Activity</th>
                  <th className="text-right">Spent</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-muted">
                      {loading ? "Loading customers from MongoDB…" : "No customers recorded yet."}
                    </td>
                  </tr>
                ) : (
                  customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <span className="mr-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-tint text-xs text-primary-dark">
                          {customer.name
                            .split(" ")
                            .map((part) => part[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                        <span className="font-semibold">{customer.name}</span>
                        {customer.email && (
                          <span className="ml-2 text-xs text-muted">{customer.email}</span>
                        )}
                      </td>
                      <td className="text-muted">{customer.city}</td>
                      <td className="text-right">{customer.orders}</td>
                      <td className="text-muted">{customer.lastOrderAt ? formatDate(customer.lastOrderAt) : "—"}</td>
                      <td className="text-right font-semibold">{formatPrice(customer.spent)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
        <Card title="Revenue by city">
          <BarList data={cities} format={formatCompact} />
        </Card>
      </div>
    </>
  );
}
