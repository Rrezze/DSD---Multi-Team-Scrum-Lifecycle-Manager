import { useCallback, useEffect, useRef, useState } from "react";

import {
  closestCenter,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";

import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { reorderBacklogTicket } from "../../productBacklogApi";
import type { BacklogTicket } from "../../productBacklogTypes";
import { reorderBacklogTicketsToDropIndex } from "../../productBacklogUtils";

const pointerAwareCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args).filter(
    (collision) => collision.id !== args.active.id
  );
  if (pointerCollisions.length > 0) {
    return pointerCollisions;
  }

  return closestCenter(args).filter(
    (collision) => collision.id !== args.active.id
  );
};

export interface ReorderNotification {
  type: "success" | "error";
  message: string;
}

interface UseBacklogTableReorderOptions {
  tickets: BacklogTicket[];
  canReorder: boolean;
  // Gives the saved order to the owner of the tickets, or its next update would undo it
  onReordered?: (tickets: BacklogTicket[]) => void;
}

export default function useBacklogTableReorder({
  tickets,
  canReorder,
  onReordered,
}: UseBacklogTableReorderOptions) {

  const latestTickets = useRef(tickets);
  const [orderedTickets, setOrderedTickets] =
    useState<BacklogTicket[]>(tickets);
  const [activeTicket, setActiveTicket] =
    useState<BacklogTicket | null>(null);
  const [activeColumnWidths, setActiveColumnWidths] =
    useState<number[]>([]);
  const ticketRows = useRef(
    new Map<number, HTMLTableRowElement>()
  );

  const isDraggingRef = useRef(false);
  const isSavingOrderRef = useRef(false);
  const reorderRequestIdRef = useRef(0);
  const [reorderNotification, setReorderNotification] =
    useState<ReorderNotification | null>(null);

  // Synchronize local state with tickets fetched from the backend.
  useEffect(() => {
    latestTickets.current = tickets;
    // The rows don't change during a drag or while its order is being saved:
    // these tickets are shown at the end of it
    if (!isDraggingRef.current && !isSavingOrderRef.current) setOrderedTickets(tickets);
  }, [tickets]);

  // Configure mouse and keyboard dragging.
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const registerTicketRow = useCallback(
    (ticketId: number, row: HTMLTableRowElement | null) => {
      if (row) {
        ticketRows.current.set(ticketId, row);
      } else {
        ticketRows.current.delete(ticketId);
      }
    }, []
  );

  const clearActiveDrag = useCallback(() => {
    isDraggingRef.current = false;
    if (!isSavingOrderRef.current) setOrderedTickets(latestTickets.current);
    setActiveTicket(null);
    setActiveColumnWidths([]);
  }, []);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      isDraggingRef.current = true;
      const current =
        orderedTickets.find(
          (ticket) => ticket.id === event.active.id
        ) ?? null;
      setActiveTicket(current);

      const activeRow =
        typeof event.active.id === "number"
          ? ticketRows.current.get(event.active.id)
          : undefined;
      setActiveColumnWidths(
        activeRow
          ? Array.from(activeRow.cells, (cell) =>
            cell.getBoundingClientRect().width
          )
          : []
      );
    },
    [orderedTickets]
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      clearActiveDrag();
      setReorderNotification(null);

      const { active, over } = event;

      if (!canReorder || !over || active.id === over.id || isSavingOrderRef.current) {
        return;
      }

      const oldIndex = orderedTickets.findIndex(
        (ticket) => ticket.id === active.id
      );
      const newIndex = orderedTickets.findIndex(
        (ticket) => ticket.id === over.id
      );

      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return;
      }

      const movedTicket = orderedTickets[oldIndex];
      const targetTicket = orderedTickets[newIndex];
      if (!movedTicket || !targetTicket) return;

      const reorder = reorderBacklogTicketsToDropIndex(
        orderedTickets,
        oldIndex,
        newIndex
      );
      if (!reorder) return;
      const { tickets: reorderedTickets, placement } = reorder;

      // Optimistic UI update
      const requestId = ++reorderRequestIdRef.current;
      isSavingOrderRef.current = true;
      setOrderedTickets(reorderedTickets);

      try {
        const savedTickets = await reorderBacklogTicket(
          movedTicket.id,
          targetTicket.id,
          placement
        );

        const savedTicketsById = new Map(
          savedTickets.map((ticket) => [ticket.id, ticket] as const)
        );
        const savedOrder = latestTickets.current
          .map(
            (ticket) =>
              savedTicketsById.get(ticket.id) ?? ticket
          )
          .sort((a, b) => a.priority - b.priority);
        latestTickets.current = savedOrder;
        setOrderedTickets(savedOrder);
        onReordered?.(savedOrder);
        setReorderNotification({
          type: "success",
          message: `"${movedTicket.title}" moved ${placement === "before" ? "above" : "below"
            } "${targetTicket.title}".`,
        });
      } catch (error) {
        setOrderedTickets(latestTickets.current);
        setReorderNotification({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "Failed to save the new ticket order.",
        });
      } finally {
        if (reorderRequestIdRef.current === requestId) {
          isSavingOrderRef.current = false;
        }
      }
    },
    [canReorder, clearActiveDrag, onReordered, orderedTickets]
  );

  return {
    orderedTickets,
    activeTicket,
    activeColumnWidths,
    reorderNotification,
    sensors: canReorder ? sensors : [],
    collisionDetection: pointerAwareCollisionDetection,
    registerTicketRow,
    handleDragStart,
    handleDragEnd,
    handleDragCancel: clearActiveDrag,
  };
}
