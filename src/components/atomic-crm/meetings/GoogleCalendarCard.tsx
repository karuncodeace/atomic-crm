import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { CalendarCheck2 } from "lucide-react";
import { useDataProvider, useGetIdentity, useNotify } from "ra-core";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import type { CrmDataProvider } from "../providers/types";
import { useGoogleConnections } from "./useMeetingData";

/**
 * Profile page: connect (or disconnect) the user's Google Calendar, so the
 * meetings they host are created there with a Meet link. Google sends the
 * user back here with ?google=connected or ?google=error.
 */
export const GoogleCalendarCard = () => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { identity } = useGetIdentity();
  const { emailOf, isPending } = useGoogleConnections();
  const [searchParams, setSearchParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const googleEmail = emailOf(identity?.id);

  const result = searchParams.get("google");
  useEffect(() => {
    if (!result) return;
    if (result === "connected") {
      notify("Google Calendar connected", { type: "success" });
      queryClient.invalidateQueries({ queryKey: ["googleConnections"] });
    } else {
      notify("Google Calendar could not be connected. Please try again.", {
        type: "error",
      });
    }
    const next = new URLSearchParams(searchParams);
    next.delete("google");
    setSearchParams(next, { replace: true });
  }, [result, notify, queryClient, searchParams, setSearchParams]);

  const connect = async () => {
    setBusy(true);
    try {
      window.location.assign(await dataProvider.getGoogleAuthUrl());
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not connect", {
        type: "error",
      });
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await dataProvider.disconnectGoogle();
      await queryClient.invalidateQueries({ queryKey: ["googleConnections"] });
      notify("Google Calendar disconnected", { type: "info" });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not disconnect", {
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  if (!identity || isPending) return null;

  return (
    <Card className="mt-4">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="size-5 text-primary" />
          <h2 className="text-lg font-semibold">Google Calendar</h2>
        </div>
        {googleEmail ? (
          <>
            <p className="text-sm text-muted-foreground">
              Connected as <span className="font-medium">{googleEmail}</span>.
              Meetings you host are created on this calendar with a Google Meet
              link, and Google emails the invites.
            </p>
            <Button
              variant="outline"
              className="w-fit"
              onClick={disconnect}
              disabled={busy}
            >
              Disconnect
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Connect your work Google account so the meetings you host get a
              Google Meet link and calendar invites automatically.
            </p>
            <Button className="w-fit" onClick={connect} disabled={busy}>
              {busy ? "Opening Google…" : "Connect Google Calendar"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};
