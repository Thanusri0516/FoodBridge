import mongoose from 'mongoose';

const donationSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: {
      type: String,
      required: true,
      enum: [
        'prepared_meals',
        'baked_goods',
        'produce',
        'dairy_chilled',
        'packaged',
        'beverages',
      ],
    },
    dietary_tags: { type: [String], default: [] },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, required: true },
    estimated_kg_per_unit: { type: Number, default: 1.0 },
    estimated_meals_per_unit: { type: Number, default: 2.0 },
    preparation_time: { type: Number, required: true },
    expires_at: { type: Number, required: true, index: true },
    storage_instructions: { type: String, default: '' },
    donor_id: { type: String, ref: 'User', required: true, index: true },
    donor_name: { type: String, required: true, trim: true },
    donor_type: {
      type: String,
      required: true,
      enum: ['restaurant', 'bakery', 'grocery', 'individual'],
    },
    donor_contact: { type: String, default: '' },
    pickup_address: { type: String, required: true, trim: true },
    pickup_instructions: { type: String, default: '' },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    // NGO Claim details
    claimed_by_id: { type: String, ref: 'User', default: null, index: true },
    claimed_by_name: { type: String, default: '' },
    claimed_by_contact: { type: String, default: '' },
    delivery_address: { type: String, default: '' },
    pickup_code: { type: String, default: '' },
    claimed_at: { type: Number, default: null },
    // Volunteer & Delivery details
    volunteer_id: { type: String, ref: 'User', default: null, index: true },
    volunteer_name: { type: String, default: '' },
    volunteer_contact: { type: String, default: '' },
    assigned_at: { type: Number, default: null },
    picked_up_at: { type: Number, default: null },
    delivered_at: { type: Number, default: null },
    completed_at: { type: Number, default: null },
    failure_reason: { type: String, default: '' },
    status: {
      type: String,
      required: true,
      default: 'available',
      enum: [
        'available',
        'claimed',
        'volunteer_assigned',
        'picked_up',
        'delivered',
        'completed',
        'expired',
        'cancelled',
        'delivery_failed',
      ],
      index: true,
    },
    created_at: { type: Number, required: true },
    updated_at: { type: Number, required: true },
  },
  {
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      },
    },
  }
);

donationSchema.index({ location: '2dsphere' });
donationSchema.index({ status: 1, expires_at: 1 });

export const Donation =
  mongoose.models.Donation || mongoose.model('Donation', donationSchema);
