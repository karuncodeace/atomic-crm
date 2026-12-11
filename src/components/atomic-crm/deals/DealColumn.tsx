import { Droppable } from "@hello-pangea/dnd";

import { useConfigurationContext } from "../root/ConfigurationContext";
import type { Deal } from "../types";
import { findDealLabel } from "./dealUtils";
import { DealCard } from "./DealCard";

export const DealColumn = ({
  stage,
  deals = [],
}: {
  stage: string;
  deals?: Deal[];
}) => {
  const columnDeals = deals ?? [];
  const totalAmount = columnDeals.reduce(
    (sum, deal) => sum + (Number(deal.amount) || 0),
    0,
  );
  const { dealStages } = useConfigurationContext();
  return (
    <div className="flex h-screen w-64 shrink-0 flex-col pb-8">
      <div className="flex flex-col items-center">
        <h3 className="text-base font-medium text-center">
          {findDealLabel(dealStages, stage)}
        </h3>
        <p className="text-sm text-muted-foreground">
          {totalAmount.toLocaleString("en-US", {
            notation: "compact",
            maximumFractionDigits: 1,
          })}
        </p>
      </div>
      <Droppable droppableId={stage}>
        {(droppableProvided, snapshot) => (
          <div
            ref={droppableProvided.innerRef}
            {...droppableProvided.droppableProps}
            className={`flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl mt-2 gap-2 ${
              snapshot.isDraggingOver ? "bg-muted" : ""
            }`}
          >
            {columnDeals.map((deal, index) => (
              <DealCard key={deal.id} deal={deal} index={index} />
            ))}
            {droppableProvided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
};
