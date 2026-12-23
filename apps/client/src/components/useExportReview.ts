import { useEffect, useLayoutEffect, useState } from "react";
import type { ExportReview, ExportSettings, Project } from "@ve/schema";
import { DeliveryReviewRequests, type ReviewState } from "../deliveryReviewRequests.js";
import type { EngineConfig } from "../engine.js";
import { closeExportReview, exportTicket, openExportReview, reviewExport } from "../projectApi.js";

export function useExportReview(config: EngineConfig, project: Project | undefined, folder: string | undefined,
  settings: ExportSettings, locked: boolean, delivery?: import("@ve/schema").Delivery) {
  const [retry, setRetry] = useState(0);
  const [consumed, setConsumed] = useState(0);
  const [requests, setRequests] = useState<DeliveryReviewRequests<ExportReview>>();
  const [state, setState] = useState<ReviewState<ExportReview>>({ status: "pending" });
  const projectId = project?.id;
  useEffect(() => {
    if (!projectId || !folder) return;
    let disposed = false;
    let owner: DeliveryReviewRequests<ExportReview> | undefined;
    setState({ status: "pending" });
    setRequests(undefined);
    async function open(id: string, path: string) {
      const ticket = await exportTicket(config);
      if (disposed) return;
      if (!ticket.ok) throw new Error(ticket.message);
      const result = await openExportReview(config, ticket.data, id, path);
      if (!result.ok) throw new Error(result.message);
      if (disposed) {
        void closeExportReview(config, result.data.dialogId);
        return;
      }
      owner = new DeliveryReviewRequests<ExportReview>(result.data.dialogId, setState);
      setRequests(owner);
    }
    void open(projectId, folder).catch(error => {
      if (!disposed) setState({ status: "failed", error });
    });
    return () => {
      disposed = true;
      if (owner) {
        owner.close();
        void closeExportReview(config, owner.dialogId);
      }
    };
  }, [config, projectId, folder, retry]);

  useLayoutEffect(() => {
    if (locked || !requests) return;
    void requests.refresh(async (dialogId, revision) => {
      const result = await reviewExport(config, dialogId, revision, settings, ...(delivery ? [delivery] : []));
      if (!result.ok) throw new Error(result.message);
      return result.data;
    });
  }, [config, requests, settings, project, locked, consumed, delivery]);
  return { state, retry: () => setRetry(value => value + 1), consume: () => setConsumed(value => value + 1) };
}
