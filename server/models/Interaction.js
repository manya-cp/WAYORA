import mongoose from 'mongoose';

export const INTERACTION_TYPES = ['view', 'save', 'select', 'vote', 'add_to_itinerary'];

const INTERACTION_WEIGHTS = {
  view: 1,
  save: 3,
  select: 4,
  vote: 4,
  add_to_itinerary: 5,
};

const interactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null, index: true },
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'VenueMetadata', required: true, index: true },
    interactionType: { type: String, enum: INTERACTION_TYPES, required: true },
    weight: { type: Number, default: 1 },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

interactionSchema.pre('save', function () {
  this.weight = INTERACTION_WEIGHTS[this.interactionType] || 1;
});

interactionSchema.index({ userId: 1, venueId: 1, interactionType: 1 });

export const Interaction =
  mongoose.models.Interaction || mongoose.model('Interaction', interactionSchema);
