import mongoose from 'mongoose';

const voteOptionSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    category: { type: String, default: 'activity' },
    costCents: { type: Number, default: 0, min: 0 },
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'VenueMetadata', default: null },
    location: {
      name: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const voteSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    slotLabel: { type: String, required: true, trim: true, maxlength: 120 },
    day: { type: Number, required: true, min: 1 },
    startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    options: { type: [voteOptionSchema], required: true },
    deadline: { type: Date, required: true },
    status: { type: String, enum: ['open', 'resolved', 'cancelled'], default: 'open', index: true },
    winningOptionId: { type: String, default: null },
    appliedItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItineraryItem', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

voteSchema.index({ tripId: 1, status: 1 });

export const Vote = mongoose.models.Vote || mongoose.model('Vote', voteSchema);
