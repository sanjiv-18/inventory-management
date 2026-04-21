const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  itemCode: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  itemName: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    required: true,
    trim: true
  },
  unit: {
    type: String,
    required: true,
    trim: true
  },
  plannedQuantity: {
    type: Number,
    required: true,
    min: 0
  },
  plannedRate: {
    type: Number,
    required: true,
    min: 0
  },
  currentStock: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  minimumStock: {
    type: Number,
    required: true,
    min: 0
  },
  dailyConsumption: {
    type: Number,
    required: true,
    min: 0,
    default: 1
  },
  leadTime: {
    type: Number,
    required: true,
    min: 0,
    default: 7 // days
  },
  safetyStock: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  supplierName: {
    type: String,
    required: true,
    trim: true
  },
  supplierContact: {
    type: String,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Virtual for planned amount
productSchema.virtual('plannedAmount').get(function() {
  return this.plannedQuantity * this.plannedRate;
});

// Virtual for reorder level
productSchema.virtual('reorderLevel').get(function() {
  return (this.dailyConsumption * this.leadTime) + this.safetyStock;
});

// Virtual for reorder quantity
productSchema.virtual('reorderQuantity').get(function() {
  const reorderLevel = this.reorderLevel;
  return reorderLevel > this.currentStock ? reorderLevel - this.currentStock : 0;
});

// Virtual for stock status
productSchema.virtual('stockStatus').get(function() {
  if (this.currentStock <= this.minimumStock) return 'critical';
  if (this.currentStock <= this.reorderLevel) return 'low';
  return 'normal';
});

// Method to check if reorder is needed
productSchema.methods.needsReorder = function() {
  return this.reorderQuantity > 0;
};

// Method to get urgency level
productSchema.methods.getUrgencyLevel = function() {
  const reorderQty = this.reorderQuantity;
  const daysOfStock = Math.floor(this.currentStock / this.dailyConsumption);
  
  if (daysOfStock <= this.leadTime) return 'urgent';
  if (daysOfStock <= this.leadTime * 2) return 'high';
  if (reorderQty > 0) return 'medium';
  return 'normal';
};

module.exports = mongoose.model('Product', productSchema);
