const express = require('express');
const Order = require('../models/Order');
const router = express.Router();

// Get variance analysis
router.get('/', async (req, res) => {
  try {
    const { startDate, endDate, productId } = req.query;
    
    const query = {};
    
    if (startDate || endDate) {
      query.orderDate = {};
      if (startDate) query.orderDate.$gte = new Date(startDate);
      if (endDate) query.orderDate.$lte = new Date(endDate);
    }

    if (productId) {
      query['items.product'] = productId;
    }

    const orders = await Order.find(query)
      .populate('items.product', 'itemName itemCode')
      .sort({ orderDate: -1 });

    // Calculate variance statistics
    let totalPlanned = 0;
    let totalActual = 0;
    let totalVariance = 0;
    const varianceDetails = [];

    orders.forEach(order => {
      order.items.forEach(item => {
        const plannedAmount = item.plannedQuantity * item.plannedRate;
        const actualAmount = item.actualQuantity * item.actualRate || 0;
        const variance = actualAmount - plannedAmount;
        const quantityVariance = (item.actualQuantity || 0) - item.plannedQuantity;
        const priceVariance = item.actualRate ? (item.actualRate - item.plannedRate) * (item.actualQuantity || 0) : 0;

        totalPlanned += plannedAmount;
        totalActual += actualAmount;
        totalVariance += variance;

        varianceDetails.push({
          orderId: order.orderId,
          orderDate: order.orderDate,
          productName: order.productName,
          item: item.product?.itemName || 'Unknown',
          plannedQuantity: item.plannedQuantity,
          plannedRate: item.plannedRate,
          plannedAmount,
          actualQuantity: item.actualQuantity || 0,
          actualRate: item.actualRate || 0,
          actualAmount,
          variance,
          quantityVariance,
          priceVariance,
          variancePercentage: plannedAmount ? ((variance / plannedAmount) * 100).toFixed(2) : 0
        });
      });
    });

    const variancePercentage = totalPlanned ? ((totalVariance / totalPlanned) * 100).toFixed(2) : 0;

    res.json({
      summary: {
        totalPlanned,
        totalActual,
        totalVariance,
        variancePercentage: parseFloat(variancePercentage),
        isProfitable: totalVariance < 0
      },
      details: varianceDetails,
      orders: orders.length
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get monthly variance trends
router.get('/trends', async (req, res) => {
  try {
    const { year = new Date().getFullYear() } = req.query;
    
    const orders = await Order.find({
      orderDate: {
        $gte: new Date(`${year}-01-01`),
        $lte: new Date(`${year}-12-31`)
      }
    }).sort({ orderDate: 1 });

    const monthlyData = {};
    
    for (let month = 1; month <= 12; month++) {
      monthlyData[month] = {
        month: new Date(year, month - 1).toLocaleString('default', { month: 'short' }),
        planned: 0,
        actual: 0,
        variance: 0
      };
    }

    orders.forEach(order => {
      const month = new Date(order.orderDate).getMonth() + 1;
      
      order.items.forEach(item => {
        const plannedAmount = item.plannedQuantity * item.plannedRate;
        const actualAmount = item.actualQuantity * item.actualRate || 0;
        const variance = actualAmount - plannedAmount;

        monthlyData[month].planned += plannedAmount;
        monthlyData[month].actual += actualAmount;
        monthlyData[month].variance += variance;
      });
    });

    res.json(Object.values(monthlyData));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
