const mongoose = require('mongoose');
const { ISSUE_TYPES, ISSUE_SEVERITIES, ISSUE_STATUSES } = require('../constants/enums');

const issueSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    key: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 5000,
    },
    type: {
      type: String,
      enum: ISSUE_TYPES,
      default: 'bug',
    },
    severity: {
      type: String,
      enum: ISSUE_SEVERITIES,
      default: 'medium',
    },
    status: {
      type: String,
      enum: ISSUE_STATUSES,
      default: 'open',
    },
    linkedTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

issueSchema.index({ project: 1, status: 1, severity: 1 });
issueSchema.index({ linkedTask: 1 });

module.exports = mongoose.model('Issue', issueSchema);
