import { AreaChart, BarList, DonutChart } from "@/components/charts";
import { OrdersTable } from "@/components/OrdersTable";
import { OverviewHeaderAndCards } from "@/components/OverviewHeaderAndCards";
import { ScopedLink } from "@/components/ScopedLink";
import { Card } from "@/components/ui";
import { categorySales, funnel, monthly, orders, productSales, trafficSources } from "@/lib/analytics";
import { formatCompact, formatNumber, formatPercent } from "@/lib/format";

export default function Overview() {
  return (
    <>
      <OverviewHeaderAndCards />

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Revenue" subtitle="Paid orders per month" className="xl:col-span-2">
          <AreaChart data={monthly.map((month) => ({ label: month.label, value: month.revenue }))} format={formatCompact} />
        </Card>
        <Card title="Sales by category" subtitle="Share of revenue">
          <DonutChart data={categorySales} format={formatCompact} centerLabel="Revenue" />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Storefront funnel" subtitle={`From landing to order · ${monthly[monthly.length - 1].label}`}>
          <BarList
            data={funnel.map((step) => ({ ...step, note: formatPercent(step.value / funnel[0].value) }))}
            format={formatNumber}
          />
        </Card>
        <Card title="Traffic sources" subtitle="Share of sessions">
          <BarList data={trafficSources} format={(value) => `${value}%`} />
        </Card>
        <Card title="Top products" subtitle="By revenue" className="md:col-span-2 xl:col-span-1">
          <BarList
            data={productSales.slice(0, 5).map((sale) => ({
              label: sale.product.name,
              value: sale.revenue,
              note: `${sale.units} sold`,
            }))}
            format={formatCompact}
          />
        </Card>
      </div>

      <section className="card mt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="card-title">Recent orders</h2>
          <ScopedLink href="/orders" className="text-sm text-primary-dark underline underline-offset-4">
            View all
          </ScopedLink>
        </div>
        <OrdersTable orders={orders.slice(0, 6)} />
      </section>
    </>
  );
}
