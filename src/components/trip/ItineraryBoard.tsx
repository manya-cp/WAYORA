import React, { useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Clock,
  Edit3,
  GripVertical,
  Lock,
  MapPin,
  Plus,
  Trash2,
  Unlock,
  Vote as VoteIcon,
  X,
} from 'lucide-react';
import { ItineraryItem, Venue } from '../../types/trip';
import { formatCents } from '../../utils/format';
import { ConfirmDialog } from '../ConfirmDialog';

interface ItineraryBoardProps {
  items: ItineraryItem[];
  dayCount: number;
  venues: Venue[];
  myTripRole: string;
  travelerCount: number;
  onCreateItem: (payload: Partial<ItineraryItem> & { venueId?: string | null }) => Promise<void>;
  onUpdateItem: (itemId: string, payload: Partial<ItineraryItem> & { expectedVersion?: number }) => Promise<void>;
  onStatusChange: (itemId: string, status: 'Drafting' | 'Voting' | 'Locked') => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

function DraggableCard({
  item,
  canEdit,
  isLeaderOrAdmin,
  onEdit,
  onStatusChange,
  onRequestDelete,
}: {
  item: ItineraryItem;
  canEdit: boolean;
  isLeaderOrAdmin: boolean;
  onEdit: (item: ItineraryItem) => void;
  onStatusChange: (itemId: string, status: 'Drafting' | 'Voting' | 'Locked') => void;
  onRequestDelete: (item: ItineraryItem) => void;
}) {
  const lockedForMe = item.status === 'Locked' && !isLeaderOrAdmin;
  const dragDisabled = !canEdit || lockedForMe;

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item._id,
    disabled: dragDisabled,
    data: { item },
  });

  const style = transform
    ? { transform: CSS.Translate.toString(transform), zIndex: isDragging ? 40 : undefined }
    : undefined;

  const statusTone =
    item.status === 'Locked'
      ? 'text-emerald-300'
      : item.status === 'Voting'
      ? 'text-[#38BDF8]'
      : 'text-[#E8963A]';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border border-white/10 bg-[#0B1424]/85 p-4 transition-shadow ${
        isDragging ? 'opacity-80 shadow-2xl ring-2 ring-[#E8963A]' : 'hover:border-white/25'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {!dragDisabled && (
            <button
              type="button"
              {...listeners}
              {...attributes}
              className="mt-0.5 cursor-grab rounded p-1 text-[#F5EFE6]/45 hover:bg-white/10 hover:text-[#F5EFE6] active:cursor-grabbing"
              aria-label={`Drag ${item.title}`}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#F5EFE6]/60">
              <span className={`font-semibold ${statusTone}`}>{item.status}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{item.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">v{item.version}</span>
            </div>
            <h4 className="mt-0.5 text-sm font-semibold text-[#F5EFE6] truncate">{item.title}</h4>
          </div>
        </div>

        <span className="font-mono text-xs font-semibold text-[#E8963A] tabular-nums shrink-0">
          {formatCents(item.costCents)}
        </span>
      </div>

      {item.description && (
        <p className="mt-2 text-xs leading-relaxed text-[#F5EFE6]/70 line-clamp-2">
          {item.description}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#F5EFE6]/65">
        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
          <Clock className="h-3.5 w-3.5 text-[#38BDF8]" />
          {item.startTime}–{item.endTime}
        </span>
        {item.location?.name && (
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 text-[#E8963A] shrink-0" />
            <span className="truncate">{item.location.name}</span>
          </span>
        )}
      </div>

      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center gap-1.5">
            {item.status === 'Drafting' && (
              <button
                type="button"
                onClick={() => onStatusChange(item._id, 'Voting')}
                className="inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-1 text-[11px] font-medium text-[#38BDF8] hover:bg-[#38BDF8]/20"
              >
                <VoteIcon className="h-3 w-3" />
                <span>Mark Voting</span>
              </button>
            )}
            {isLeaderOrAdmin && item.status !== 'Locked' && (
              <button
                type="button"
                onClick={() => onStatusChange(item._id, 'Locked')}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <Lock className="h-3 w-3" />
                <span>Lock</span>
              </button>
            )}
            {isLeaderOrAdmin && item.status === 'Locked' && (
              <button
                type="button"
                onClick={() => onStatusChange(item._id, 'Drafting')}
                className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
              >
                <Unlock className="h-3 w-3" />
                <span>Leader Unlock</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!lockedForMe && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="rounded-md p-1.5 text-[#F5EFE6]/65 hover:bg-white/10 hover:text-[#F5EFE6]"
                  aria-label={`Edit ${item.title}`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDelete(item)}
                  className="rounded-md p-1.5 text-red-300/75 hover:bg-red-500/15 hover:text-red-200"
                  aria-label={`Remove ${item.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DayColumn({
  day,
  items,
  canEdit,
  isLeaderOrAdmin,
  onAddForDay,
  onEdit,
  onStatusChange,
  onRequestDelete,
}: {
  day: number;
  items: ItineraryItem[];
  canEdit: boolean;
  isLeaderOrAdmin: boolean;
  onAddForDay: (day: number) => void;
  onEdit: (item: ItineraryItem) => void;
  onStatusChange: (itemId: string, status: 'Drafting' | 'Voting' | 'Locked') => void;
  onRequestDelete: (item: ItineraryItem) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day-${day}` });
  const dayTotal = items.reduce((s, it) => s + (it.costCents || 0), 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-2xl border p-4 transition-colors min-h-[280px] ${
        isOver
          ? 'border-[#E8963A] bg-[#101E36]/95'
          : 'border-white/10 bg-[#101E36]/80 backdrop-blur-xl'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#F5EFE6]">Day {day}</h3>
          <p className="font-mono text-xs text-[#F5EFE6]/60 tabular-nums">
            {items.length} item{items.length === 1 ? '' : 's'} · {formatCents(dayTotal)}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => onAddForDay(day)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-white/15 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#E8963A]" />
            <span>Add</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-[#F5EFE6]/50">
          Drop an activity card here or click Add to schedule Day {day}.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <DraggableCard
              key={item._id}
              item={item}
              canEdit={canEdit}
              isLeaderOrAdmin={isLeaderOrAdmin}
              onEdit={onEdit}
              onStatusChange={onStatusChange}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ItineraryBoard({
  items,
  dayCount,
  venues,
  myTripRole,
  travelerCount,
  onCreateItem,
  onUpdateItem,
  onStatusChange,
  onDeleteItem,
}: ItineraryBoardProps) {
  const canEdit = myTripRole !== 'Viewer';
  const isLeaderOrAdmin = myTripRole === 'Leader' || myTripRole === 'Admin';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ItineraryItem | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ItineraryItem['category']>('activity');
  const [day, setDay] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [costDollars, setCostDollars] = useState('0');
  const [locationName, setLocationName] = useState('');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAddModal = (targetDay: number, defaultCategory: ItineraryItem['category'] = 'activity') => {
    setEditingItem(null);
    setTitle('');
    setDescription('');
    setCategory(defaultCategory);
    setDay(targetDay);
    setStartTime(defaultCategory === 'lodging' ? '15:00' : '17:00');
    setEndTime(defaultCategory === 'lodging' ? '23:00' : '19:30');
    setCostDollars('0');
    setLocationName('');
    setSelectedVenueId('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ItineraryItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setDescription(item.description || '');
    setCategory(item.category);
    setDay(item.day);
    setStartTime(item.startTime);
    setEndTime(item.endTime);
    setCostDollars(String((item.costCents || 0) / 100));
    setLocationName(item.location?.name || '');
    setSelectedVenueId(item.venueId || '');
    setFormError(null);
    setModalOpen(true);
  };

  const applyVenuePreset = (venueId: string) => {
    setSelectedVenueId(venueId);
    const v = venues.find((ven) => ven._id === venueId);
    if (!v) return;
    setTitle(v.name);
    setDescription(v.description);
    setCategory(v.category);
    setLocationName(`${v.neighborhood || v.destination}`);
    setCostDollars(String(((v.pricePerPersonCents * Math.max(1, travelerCount)) / 100).toFixed(2)));
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (endTime <= startTime) {
      setFormError('End time must be later than start time.');
      return;
    }

    const v = venues.find((ven) => ven._id === selectedVenueId);

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        day: Number(day),
        startTime,
        endTime,
        costCents: Math.max(0, Math.round(Number(costDollars || 0) * 100)),
        venueId: selectedVenueId || null,
        location: {
          name: locationName.trim(),
          lat: v?.coordinates?.lat ?? editingItem?.location?.lat ?? null,
          lng: v?.coordinates?.lng ?? editingItem?.location?.lng ?? null,
        },
      };

      if (editingItem) {
        await onUpdateItem(editingItem._id, {
          ...payload,
          expectedVersion: editingItem.version,
        });
      } else {
        await onCreateItem(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith('day-')) return;
    const targetDay = Number(overId.replace('day-', ''));
    const draggedItem = items.find((it) => it._id === String(active.id));
    if (!draggedItem || draggedItem.day === targetDay) return;

    await onUpdateItem(draggedItem._id, {
      day: targetDay,
      expectedVersion: draggedItem.version,
    });
  };

  const days = Array.from({ length: Math.max(1, dayCount) }, (_, idx) => idx + 1);

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#F5EFE6]/70">
            Drag itinerary cards between days to reschedule. Lifecycle: Drafting → Voting → Locked.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAddModal(1, 'activity')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8963A] px-3.5 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Activity</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal(1, 'lodging')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#F5EFE6] hover:bg-white/15"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Lodging</span>
            </button>
          </div>
        </div>
      )}

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {days.map((d) => {
            const dayItems = items
              .filter((it) => it.day === d)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <DayColumn
                key={d}
                day={d}
                items={dayItems}
                canEdit={canEdit}
                isLeaderOrAdmin={isLeaderOrAdmin}
                onAddForDay={(dayNum) => openAddModal(dayNum, 'activity')}
                onEdit={openEditModal}
                onStatusChange={onStatusChange}
                onRequestDelete={(it) => setItemToDelete(it)}
              />
            );
          })}
        </div>
      </DndContext>

      {/* Add/Edit Activity Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#101E36] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <h3 className="font-display text-xl font-semibold text-[#F5EFE6]">
                {editingItem ? 'Edit Itinerary Card' : 'Add to Itinerary'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#F5EFE6]/60 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-400/30 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveModal} className="space-y-4">
              {!editingItem && venues.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">
                    Quick-fill from Verified Venue Dataset (optional)
                  </label>
                  <select
                    value={selectedVenueId}
                    onChange={(e) => applyVenuePreset(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 text-xs text-[#F5EFE6]"
                  >
                    <option value="">-- Custom entry --</option>
                    {venues.map((v) => (
                      <option key={v._id} value={v._id}>
                        {v.name} ({v.destination} · {formatCents(v.pricePerPersonCents)}/pp)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Gion Evening Heritage Tour"
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3.5 py-2 text-sm text-[#F5EFE6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ItineraryItem['category'])}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 text-sm text-[#F5EFE6]"
                  >
                    <option value="activity">Activity</option>
                    <option value="restaurant">Restaurant</option>
                    <option value="attraction">Attraction</option>
                    <option value="lodging">Lodging</option>
                    <option value="transit">Transit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Day</label>
                  <select
                    value={day}
                    onChange={(e) => setDay(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 text-sm text-[#F5EFE6]"
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>
                        Day {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Start</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">End</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">
                    Group Cost ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={costDollars}
                    onChange={(e) => setCostDollars(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Location</label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="Gion, Kyoto"
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3.5 py-2 text-sm text-[#F5EFE6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3.5 py-2 text-sm text-[#F5EFE6]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-[#F5EFE6]/80 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#E8963A] px-5 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add to Board'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(itemToDelete)}
        title="Remove Itinerary Item?"
        description={`Remove "${itemToDelete?.title}" from Day ${itemToDelete?.day}? Budget totals and conflicts will recalculate automatically.`}
        confirmLabel="Remove Item"
        onCancel={() => setItemToDelete(null)}
        onConfirm={async () => {
          if (itemToDelete) {
            await onDeleteItem(itemToDelete._id);
            setItemToDelete(null);
          }
        }}
      />
    </div>
  );
}
