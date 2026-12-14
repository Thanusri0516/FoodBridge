import mongoose from 'mongoose';

const statusEventSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    entity_type: {
      type: String,
      required: true,
      enum: ['donation', 'reservation'],
    },
    entity_id: { type: String, required: true, index: true },
    from_status: { type: String, default: null },
    to_status: { type: String, required: true },
    actor: { type: String, required: true },
    note: { type: String, default: '' },
    created_at: { type: Number, required: true, index: true },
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

statusEventSchema.index({ entity_type: 1, entity_id: 1, created_at: 1 });

export const StatusEvent =
  mongoose.models.StatusEvent ||
  mongoose.model('StatusEvent', statusEventSchema);
