const mongoose = require('mongoose');

const AVATAR_PALETTE = [
  '#4F46E5',
  '#0284C7',
  '#0D9488',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#2563EB',
];

function pickAvatarColor(name = '') {
  const code = name.charCodeAt(0) || 0;
  return AVATAR_PALETTE[code % AVATAR_PALETTE.length];
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    globalRole: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    avatarColor: {
      type: String,
      default: function () {
        return pickAvatarColor(this.name);
      },
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('User', userSchema);
