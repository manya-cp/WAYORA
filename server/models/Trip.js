import mongoose from 'mongoose';

const tripMemberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['Viewer', 'Planner', 'Leader'], default: 'Planner' },
    weight: { type: Number, default: 1, min: 0.25, max: 10 },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    destination: { type: String, required: true, trim: true, maxlength: 120, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    totalBudgetCents: { type: Number, required: true, min: 0 },
    maxTravelers: { type: Number, required: true, min: 1, max: 50, default: 8 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    inviteCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: { type: [tripMemberSchema], default: [] },
    settings: {
      splitMode: { type: String, enum: ['equal', 'weighted'], default: 'equal' },
      currency: { type: String, default: 'USD', maxlength: 8 },
      travelBufferMinutes: { type: Number, default: 30, min: 0, max: 180 },
      proximityRadiusKm: { type: Number, default: 2, min: 0.2, max: 50 },
    },
    status: { type: String, enum: ['planning', 'active', 'completed'], default: 'planning' },
  },
  { timestamps: true }
);

tripSchema.index({ 'members.user': 1 });

export const Trip = mongoose.models.Trip || mongoose.model('Trip', tripSchema);
