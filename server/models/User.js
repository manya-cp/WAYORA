import mongoose from 'mongoose';

export const USER_ROLES = ['Viewer', 'Planner', 'Leader', 'Admin'];

const refreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, default: 'Planner', index: true },
    preferences: {
      dietaryTags: { type: [String], default: [] },
      budgetCeilingCents: { type: Number, default: 250000, min: 0 },
      homeCity: { type: String, default: '', trim: true, maxlength: 80 },
      travelStyle: { type: String, default: 'balanced', trim: true, maxlength: 40 },
    },
    refreshTokens: { type: [refreshTokenSchema], default: [] },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    preferences: {
      dietaryTags: this.preferences?.dietaryTags || [],
      budgetCeilingCents: this.preferences?.budgetCeilingCents ?? 250000,
      homeCity: this.preferences?.homeCity || '',
      travelStyle: this.preferences?.travelStyle || 'balanced',
    },
    createdAt: this.createdAt,
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
