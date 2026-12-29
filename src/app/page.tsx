"use client";

import { useEffect, useState } from "react";
import { AreaChart, BarList, DonutChart } from "@/components/charts";
import { OrdersTable } from "@/components/OrdersTable";
import { OverviewHeaderAndCards, type LiveOverviewPayload } from "@/components/OverviewHeaderAndCards";
import { ScopedLink } from "@/components/ScopedLink";
import { Card } from "@/components/ui";
import { analyticsApi, useAuthSession } from "@/lib/apiClient";
import { formatCompact, formatNumber } from "@/lib/format";

export default function Overview() {
  const auth = useAuthSession();
  const [overview, setOverview] = useState<LiveOverviewPayload | null>(null);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    analyticsApi
      .overview()
      .then((res) => {
        if (!active || !res) return;
        setOverview(res as unknown as LiveOverviewPayload);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const monthlySeries = (overview?.monthly ?? []).map((m) => ({
    label: m.month,
    value: m.revenue,
  }));

  const categorySeries = overview?.byCategory ?? [];
  const statusSeries = (overview?.byStatus ?? []).map((s) => ({
    label: s.label,
    value: s.value,
    note: s.revenue ? formatCompact(s.revenue) : undefined,
  }));
  const citySeries = (overview?.byCity ?? []).map((c) => ({
    label: c.label,
    value: c.value,
    note: c.orders ? `${c.orders} orders` : undefined,
  }));
  const topProductSeries = (overview?.topProducts ?? []).map((p) => ({
    label: p.name,
    value: p.revenue,
    note: `${p.units} sold`,
  }));

  return (
    <>
      <OverviewHeaderAndCards overview={overview} />

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Revenue" subtitle="Monthly orders revenue from MongoDB" className="xl:col-span-2">
          <AreaChart data={monthlySeries} format={formatCompact} />
        </Card>
        <Card title="Sales by category" subtitle="Share of revenue">
          <DonutChart data={categorySeries} format={formatCompact} centerLabel="Revenue" />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Order status breakdown" subtitle="All recorded orders">
          <BarList data={statusSeries} format={formatNumber} />
        </Card>
        <Card title="Top cities" subtitle="Revenue by customer city">
          <BarList data={citySeries} format={formatCompact} />
        </Card>
        <Card title="Top products" subtitle="By revenue" className="md:col-span-2 xl:col-span-1">
          <BarList data={topProductSeries} format={formatCompact} />
        </Card>
      </div>

      <section className="card mt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="card-title">Recent orders</h2>
          <ScopedLink href="/orders" className="text-sm text-primary-dark underline underline-offset-4">
            View all
          </ScopedLink>
        </div>
        <OrdersTable limit={6} />
      </section>
    </>
  );
}
