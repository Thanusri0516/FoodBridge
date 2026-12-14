import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    donation_id: {
      type: String,
      ref: 'Donation',
      required: true,
      index: true,
    },
    claimer_name: { type: String, required: true, trim: true },
    claimer_type: {
      type: String,
      required: true,
      enum: ['ngo', 'volunteer'],
    },
    claimer_contact: { type: String, default: '' },
    claimed_quantity: { type: Number, required: true, min: 0.001 },
    pickup_code: { type: String, required: true },
    notes: { type: String, default: '' },
    status: {
      type: String,
      required: true,
      default: 'reserved',
      enum: [
        'reserved',
        'picked_up',
        'in_transit',
        'delivered',
        'cancelled',
        'expired',
      ],
      index: true,
    },
    created_at: { type: Number, required: true },
    updated_at: { type: Number, required: true },
    picked_up_at: { type: Number, default: null },
    in_transit_at: { type: Number, default: null },
    delivered_at: { type: Number, default: null },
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

export const Reservation =
  mongoose.models.Reservation ||
  mongoose.model('Reservation', reservationSchema);
