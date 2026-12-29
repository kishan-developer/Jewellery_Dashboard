import type { ReactNode } from "react";
import { OffersAndCouponsView } from "@/components/OffersAndCouponsView";
import {
  CustomerCatalogueView,
  CustomerDashboardView,
  CustomerOrdersView,
  CustomerProfileView,
  CustomJewelleryView,
  GoldSavingSchemeView,
  SupportComplaintsView,
} from "@/components/CustomerModules";
import {
  BankAccountsView,
  FinanceLedgerView,
  GoldRateSettingsView,
  GstReportsView,
  ProfitLossView,
  ReportsView,
  SettingsFormView,
} from "@/components/FinanceAndSettingsModules";
import { HomeBannersManager } from "@/components/HomeBannersManager";
import { HomeSectionsManager } from "@/components/HomeSectionsManager";
import { WebsiteNavigationManager } from "@/components/WebsiteNavigationManager";
import {
  DamagedJewelleryView,
  LowStockAlertsView,
  PhysicalStockAuditView,
  StockAdjustmentView,
  StockInOutView,
  StockOverviewView,
  StockRequestsView,
  StockTransfersView,
} from "@/components/InventoryModules";
import {
  BarcodeManagementView,
  CategoriesView,
  CollectionsView,
  MetalPurityView,
  ProductAttributesView,
  ProductPricingView,
} from "@/components/JewelleryModules";
import {
  ExchangeManagementView,
  PurchaseOrdersView,
  RepairOrdersView,
  SalesReturnsView,
  SupplierManagementView,
} from "@/components/OperationsModules";
import {
  ActivityLogsView,
  BusinessAnalyticsView,
  DailySalesOverviewView,
  NotificationsView,
} from "@/components/OverviewModules";
import { ProductReviewsManager } from "@/components/ProductReviewsManager";
import { RolePermissionsView } from "@/components/RolePermissionsView";
import { UserManagementView } from "@/components/UserManagementView";

export const moduleRenderers: Record<string, () => ReactNode> = {
  // Overview
  "business-analytics": () => <BusinessAnalyticsView />,
  "daily-sales-overview": () => <DailySalesOverviewView />,
  notifications: () => <NotificationsView />,
  "activity-logs": () => <ActivityLogsView />,

  // User & Role Management
  "all-users": () => <UserManagementView preset="all" />,
  managers: () => <UserManagementView preset="managers" />,
  "role-and-permissions": () => <RolePermissionsView />,

  // Jewellery Management
  "product-reviews": () => <ProductReviewsManager />,
  categories: () => <CategoriesView />,
  collections: () => <CollectionsView />,
  "home-page": () => <HomeSectionsManager />,
  "home-banners": () => <HomeBannersManager />,
  "website-navigation": () => <WebsiteNavigationManager />,
  "product-attributes": () => <ProductAttributesView />,
  "barcode-management": () => <BarcodeManagementView />,
  "product-pricing": () => <ProductPricingView />,
  "metal-purity": () => <MetalPurityView />,

  // Inventory Management
  "stock-overview": () => <StockOverviewView title="Stock Overview" />,
  "inventory-overview": () => <StockOverviewView title="Inventory Overview" />,
  "stock-in-out": () => <StockInOutView />,
  "stock-transfers": () => <StockTransfersView />,
  "low-stock-alerts": () => <LowStockAlertsView />,
  "stock-adjustment": () => <StockAdjustmentView />,
  "physical-stock-audit": () => <PhysicalStockAuditView />,
  "damaged-jewellery": () => <DamagedJewelleryView />,
  "stock-requests": () => <StockRequestsView />,

  // Sales & Purchases
  "offers-and-coupons": () => <OffersAndCouponsView />,
  "sales-returns": () => <SalesReturnsView />,
  "purchase-orders": () => <PurchaseOrdersView title="Purchase Orders" />,
  "purchase-requests": () => <PurchaseOrdersView title="Purchase Requests" />,
  "purchase-history": () => <PurchaseOrdersView title="Purchase History" />,
  "supplier-management": () => <SupplierManagementView />,
  "repair-orders": () => <RepairOrdersView title="Repair Orders" />,
  "repair-management": () => <RepairOrdersView title="Repair Management" />,
  "exchange-management": () => <ExchangeManagementView title="Exchange Management" />,
  "exchange-and-returns": () => <ExchangeManagementView title="Exchange & Returns" />,

  // Finance & Reports
  transactions: () => <FinanceLedgerView mode="transactions" />,
  payments: () => <FinanceLedgerView mode="payments" />,
  expenses: () => <FinanceLedgerView mode="expenses" />,
  "expense-requests": () => <FinanceLedgerView mode="expense-requests" />,
  "cash-book": () => <FinanceLedgerView mode="cash-book" />,
  "bank-accounts": () => <BankAccountsView />,
  "gst-reports": () => <GstReportsView />,
  "profit-and-loss": () => <ProfitLossView />,
  "outstanding-payments": () => <FinanceLedgerView mode="outstanding" />,
  "daily-closing-report": () => <ReportsView kind="daily-closing" />,
  "sales-reports": () => <ReportsView kind="sales" />,
  "stock-reports": () => <ReportsView kind="stock" />,

  // Settings
  "store-settings": () => <SettingsFormView kind="store" />,
  "gold-rate-settings": () => <GoldRateSettingsView />,
  "invoice-settings": () => <SettingsFormView kind="invoice" />,
  "notification-settings": () => <SettingsFormView kind="notification" />,
  "backup-and-security": () => <SettingsFormView kind="backup" />,

  // Customer Portal
  "my-dashboard": () => <CustomerDashboardView />,
  "my-profile": () => <CustomerProfileView mode="profile" />,
  "address-book": () => <CustomerProfileView mode="address" />,
  wishlist: () => <CustomerCatalogueView mode="wishlist" />,
  "browse-jewellery": () => <CustomerCatalogueView mode="browse" />,
  "gold-jewellery": () => <CustomerCatalogueView mode="gold" />,
  "new-collections": () => <CustomerCatalogueView mode="new" />,
  "custom-jewellery-requests": () => <CustomJewelleryView />,
  "my-orders": () => <CustomerOrdersView mode="orders" />,
  "order-tracking": () => <CustomerOrdersView mode="tracking" />,
  "order-history": () => <CustomerOrdersView mode="history" />,
  "my-invoices": () => <CustomerOrdersView mode="invoices" />,
  "returns-and-exchanges": () => <CustomerOrdersView mode="returns" />,
  "payment-history": () => <CustomerOrdersView mode="payments" />,
  "gold-saving-scheme": () => <GoldSavingSchemeView mode="overview" />,
  "monthly-installments": () => <GoldSavingSchemeView mode="installments" />,
  "payment-schedule": () => <GoldSavingSchemeView mode="schedule" />,
  "scheme-history": () => <GoldSavingSchemeView mode="history" />,
  "support-and-complaints": () => <SupportComplaintsView />,
};
