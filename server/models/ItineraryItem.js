import mongoose from 'mongoose';

export const ITEM_STATUSES = ['Drafting', 'Voting', 'Locked'];
export const ITEM_CATEGORIES = ['activity', 'lodging', 'restaurant', 'attraction', 'transit'];

const itineraryItemSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 140 },
    description: { type: String, default: '', trim: true, maxlength: 800 },
    category: { type: String, enum: ITEM_CATEGORIES, default: 'activity' },
    day: { type: Number, required: true, min: 1, max: 60 },
    startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    costCents: { type: Number, default: 0, min: 0 },
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'VenueMetadata', default: null },
    venueCode: { type: String, default: null },
    location: {
      name: { type: String, default: '', trim: true, maxlength: 160 },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    status: { type: String, enum: ITEM_STATUSES, default: 'Drafting', index: true },
    lockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    version: { type: Number, default: 1, min: 1 },
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

itineraryItemSchema.index({ tripId: 1, day: 1, startTime: 1, order: 1 });

export const ItineraryItem =
  mongoose.models.ItineraryItem || mongoose.model('ItineraryItem', itineraryItemSchema);
