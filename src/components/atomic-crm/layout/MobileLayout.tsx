import { Error } from "@/components/admin/error";
import { Notification } from "@/components/admin/notification";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense, type ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { DataImportProvider } from "../dataImport/DataImportProvider";
import { ImpersonationBanner } from "../impersonation/ImpersonationBanner";
import { ImpersonationProvider } from "../impersonation/ImpersonationContext";
import { useConfigurationLoader } from "../root/useConfigurationLoader";
import { MobileNavigation } from "./MobileNavigation";
import { PullToRefresh } from "./PullToRefresh";

export const MobileLayout = ({ children }: { children: ReactNode }) => {
  useConfigurationLoader();
  return (
    <DataImportProvider>
      <ImpersonationProvider>
        <PullToRefresh />
        <ImpersonationBanner />
        <ErrorBoundary FallbackComponent={Error}>
          <Suspense fallback={<Skeleton className="h-12 w-12 rounded-full" />}>
            {children}
          </Suspense>
        </ErrorBoundary>
        <MobileNavigation />
        <Notification mobileOffset={{ bottom: "72px" }} />
      </ImpersonationProvider>
    </DataImportProvider>
  );
};
