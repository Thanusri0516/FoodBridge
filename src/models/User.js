import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password_hash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: ['donor', 'ngo', 'volunteer'],
      index: true,
    },
    organization_name: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    lat: { type: Number, default: 12.9716 },
    lng: { type: Number, default: 77.5946 },
    created_at: { type: Number, required: true },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        delete ret.password_hash;
        return ret;
      },
    },
  }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
