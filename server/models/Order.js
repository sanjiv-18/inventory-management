const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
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
  actualQuantity: {
    type: Number,
    min: 0
  },
  actualRate: {
    type: Number,
    min: 0
  }
}, { _id: false });

// Virtuals for order items
orderItemSchema.virtual('plannedAmount').get(function() {
  return this.plannedQuantity * this.plannedRate;
});

orderItemSchema.virtual('actualAmount').get(function() {
  if (this.actualQuantity && this.actualRate) {
    return this.actualQuantity * this.actualRate;
  }
  return 0;
});

orderItemSchema.virtual('variance').get(function() {
  return this.actualAmount - this.plannedAmount;
});

orderItemSchema.virtual('quantityVariance').get(function() {
  if (this.actualQuantity) {
    return this.actualQuantity - this.plannedQuantity;
  }
  return 0;
});

orderItemSchema.virtual('priceVariance').get(function() {
  if (this.actualQuantity && this.actualRate) {
    return (this.actualRate - this.plannedRate) * this.actualQuantity;
  }
  return 0;
});

const orderSchema = new mongoose.Schema({
  orderId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  productName: {
    type: String,
    required: true,
    trim: true
  },
  orderDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  expectedDeliveryDate: {
    type: Date
  },
  status: {
    type: String,
    enum: ['planned', 'in-progress', 'completed', 'cancelled'],
    default: 'planned'
  },
  items: [orderItemSchema],
  totalPlannedAmount: {
    type: Number,
    min: 0
  },
  totalActualAmount: {
    type: Number,
    min: 0,
    default: 0
  },
  totalVariance: {
    type: Number,
    default: 0
  },
  notes: {
    type: String,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Calculate totals before saving
orderSchema.pre('save', function(next) {
  // Calculate planned total
  this.totalPlannedAmount = this.items.reduce((total, item) => {
    return total + (item.plannedQuantity * item.plannedRate);
  }, 0);

  // Calculate actual total and variance
  this.totalActualAmount = this.items.reduce((total, item) => {
    if (item.actualQuantity && item.actualRate) {
      return total + (item.actualQuantity * item.actualRate);
    }
    return total;
  }, 0);

  this.totalVariance = this.totalActualAmount - this.totalPlannedAmount;

  next();
});

// Method to get variance percentage
orderSchema.methods.getVariancePercentage = function() {
  if (this.totalPlannedAmount === 0) return 0;
  return ((this.totalVariance / this.totalPlannedAmount) * 100).toFixed(2);
};

// Method to check if order is profitable
orderSchema.methods.isProfitable = function() {
  return this.totalVariance < 0;
};

// Method to get status color
orderSchema.methods.getStatusColor = function() {
  switch (this.status) {
    case 'planned': return 'blue';
    case 'in-progress': return 'yellow';
    case 'completed': return 'green';
    case 'cancelled': return 'red';
    default: return 'gray';
  }
};

module.exports = mongoose.model('Order', orderSchema);
