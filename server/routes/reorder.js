const express = require('express');
const Product = require('../models/Product');
const router = express.Router();

// Get reorder predictions
router.get('/', async (req, res) => {
  try {
    const products = await Product.find({ isActive: true });
    
    const reorderPredictions = products
      .filter(product => product.needsReorder())
      .map(product => {
        const reorderLevel = product.reorderLevel;
        const reorderQuantity = product.reorderQuantity;
        const urgencyLevel = product.getUrgencyLevel();
        const daysOfStock = Math.floor(product.currentStock / product.dailyConsumption);
        
        return {
          _id: product._id,
          itemCode: product.itemCode,
          itemName: product.itemName,
          category: product.category,
          currentStock: product.currentStock,
          minimumStock: product.minimumStock,
          reorderLevel,
          reorderQuantity,
          urgencyLevel,
          stockStatus: product.stockStatus,
          dailyConsumption: product.dailyConsumption,
          leadTime: product.leadTime,
          safetyStock: product.safetyStock,
          supplierName: product.supplierName,
          daysOfStock,
          estimatedStockoutDate: new Date(Date.now() + (daysOfStock * 24 * 60 * 60 * 1000))
        };
      })
      .sort((a, b) => {
        // Sort by urgency level first
        const urgencyOrder = { urgent: 0, high: 1, medium: 2, normal: 3 };
        if (urgencyOrder[a.urgencyLevel] !== urgencyOrder[b.urgencyLevel]) {
          return urgencyOrder[a.urgencyLevel] - urgencyOrder[b.urgencyLevel];
        }
        // Then by days of stock
        return a.daysOfStock - b.daysOfStock;
      });

    res.json({
      predictions: reorderPredictions,
      summary: {
        total: reorderPredictions.length,
        urgent: reorderPredictions.filter(p => p.urgencyLevel === 'urgent').length,
        high: reorderPredictions.filter(p => p.urgencyLevel === 'high').length,
        medium: reorderPredictions.filter(p => p.urgencyLevel === 'medium').length
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get reorder suggestions for a specific product
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const reorderLevel = product.reorderLevel;
    const reorderQuantity = product.reorderQuantity;
    const urgencyLevel = product.getUrgencyLevel();
    const daysOfStock = Math.floor(product.currentStock / product.dailyConsumption);

    res.json({
      product: {
        _id: product._id,
        itemCode: product.itemCode,
        itemName: product.itemName,
        category: product.category,
        currentStock: product.currentStock,
        minimumStock: product.minimumStock,
        dailyConsumption: product.dailyConsumption,
        leadTime: product.leadTime,
        safetyStock: product.safetyStock,
        supplierName: product.supplierName
      },
      analysis: {
        reorderLevel,
        reorderQuantity,
        urgencyLevel,
        stockStatus: product.stockStatus,
        daysOfStock,
        needsReorder: product.needsReorder(),
        estimatedStockoutDate: new Date(Date.now() + (daysOfStock * 24 * 60 * 60 * 1000)),
        recommendedOrderDate: new Date(Date.now() + ((daysOfStock - product.leadTime) * 24 * 60 * 60 * 1000))
      },
      calculation: {
        formula: 'Reorder Level = (Daily Consumption × Lead Time) + Safety Stock',
        reorderLevelCalculation: `(${product.dailyConsumption} × ${product.leadTime}) + ${product.safetyStock} = ${reorderLevel}`,
        reorderQuantityCalculation: `${reorderLevel} - ${product.currentStock} = ${reorderQuantity}`
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get reorder trends
router.get('/trends/analysis', async (req, res) => {
  try {
    const { period = '30' } = req.query; // days
    
    const products = await Product.find({ isActive: true });
    
    const trends = products.map(product => {
      const historicalConsumption = product.dailyConsumption * parseInt(period);
      const projectedStock = product.currentStock - historicalConsumption;
      const willNeedReorder = projectedStock <= product.reorderLevel;
      
      return {
        itemCode: product.itemCode,
        itemName: product.itemName,
        category: product.category,
        currentStock: product.currentStock,
        projectedStock,
        consumptionRate: product.dailyConsumption,
        trend: willNeedReorder ? 'declining' : 'stable',
        riskLevel: willNeedReorder ? 'high' : 'low'
      };
    });

    res.json({
      period: `${period} days`,
      trends,
      summary: {
        total: trends.length,
        declining: trends.filter(t => t.trend === 'declining').length,
        stable: trends.filter(t => t.trend === 'stable').length,
        highRisk: trends.filter(t => t.riskLevel === 'high').length
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
