const express = require('express');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');
const Product = require('../models/Product');
const Order = require('../models/Order');
const router = express.Router();

// Generate variance report
router.get('/variance', async (req, res) => {
  try {
    const { format = 'pdf', startDate, endDate } = req.query;
    
    const query = {};
    if (startDate || endDate) {
      query.orderDate = {};
      if (startDate) query.orderDate.$gte = new Date(startDate);
      if (endDate) query.orderDate.$lte = new Date(endDate);
    }

    const orders = await Order.find(query)
      .populate('items.product', 'itemName itemCode category')
      .sort({ orderDate: -1 });

    if (format === 'excel') {
      return generateExcelVarianceReport(res, orders, startDate, endDate);
    } else {
      return generatePDFVarianceReport(res, orders, startDate, endDate);
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Generate inventory report
router.get('/inventory', async (req, res) => {
  try {
    const { format = 'pdf', category } = req.query;
    
    const query = { isActive: true };
    if (category) {
      query.category = category;
    }

    const products = await Product.find(query).sort({ category: 1, itemName: 1 });

    if (format === 'excel') {
      return generateExcelInventoryReport(res, products);
    } else {
      return generatePDFInventoryReport(res, products);
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Generate reorder report
router.get('/reorder', async (req, res) => {
  try {
    const { format = 'pdf' } = req.query;
    
    const products = await Product.find({ isActive: true });
    const reorderPredictions = products
      .filter(product => product.needsReorder())
      .map(product => ({
        ...product.toObject(),
        reorderLevel: product.reorderLevel,
        reorderQuantity: product.reorderQuantity,
        urgencyLevel: product.getUrgencyLevel(),
        stockStatus: product.stockStatus
      }))
      .sort((a, b) => b.reorderQuantity - a.reorderQuantity);

    if (format === 'excel') {
      return generateExcelReorderReport(res, reorderPredictions);
    } else {
      return generatePDFReorderReport(res, reorderPredictions);
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PDF Generation Functions
function generatePDFVarianceReport(res, orders, startDate, endDate) {
  const doc = new PDFDocument();
  
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=variance-report.pdf');
  
  doc.pipe(res);
  
  // Header
  doc.fontSize(20).text('Variance Analysis Report', { align: 'center' });
  doc.moveDown();
  
  if (startDate || endDate) {
    doc.fontSize(12).text(`Period: ${startDate || 'Start'} to ${endDate || 'End'}`, { align: 'center' });
    doc.moveDown();
  }
  
  // Summary
  let totalPlanned = 0;
  let totalActual = 0;
  let totalVariance = 0;
  
  orders.forEach(order => {
    order.items.forEach(item => {
      totalPlanned += item.plannedQuantity * item.plannedRate;
      totalActual += (item.actualQuantity || 0) * (item.actualRate || 0);
    });
  });
  
  totalVariance = totalActual - totalPlanned;
  
  doc.fontSize(14).text('Summary:', { underline: true });
  doc.fontSize(12).text(`Total Planned Cost: ₹${totalPlanned.toLocaleString('en-IN')}`);
  doc.text(`Total Actual Cost: ₹${totalActual.toLocaleString('en-IN')}`);
  doc.text(`Total Variance: ₹${totalVariance.toLocaleString('en-IN')}`);
  doc.text(`Variance Percentage: ${totalPlanned ? ((totalVariance / totalPlanned) * 100).toFixed(2) : 0}%`);
  doc.moveDown();
  
  // Detailed table
  doc.fontSize(14).text('Detailed Variance:', { underline: true });
  doc.moveDown();
  
  orders.forEach(order => {
    doc.fontSize(12).text(`Order ID: ${order.orderId}`, { bold: true });
    doc.text(`Date: ${order.orderDate.toLocaleDateString()}`);
    
    order.items.forEach(item => {
      const plannedAmount = item.plannedQuantity * item.plannedRate;
      const actualAmount = (item.actualQuantity || 0) * (item.actualRate || 0);
      const variance = actualAmount - plannedAmount;
      
      doc.text(`  ${item.product?.itemName || 'Unknown'}`);
      doc.text(`    Planned: ${item.plannedQuantity} × ₹${item.plannedRate} = ₹${plannedAmount}`);
      doc.text(`    Actual: ${item.actualQuantity || 0} × ₹${item.actualRate || 0} = ₹${actualAmount}`);
      doc.text(`    Variance: ₹${variance}`);
    });
    
    doc.moveDown();
  });
  
  doc.end();
}

function generatePDFInventoryReport(res, products) {
  const doc = new PDFDocument();
  
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=inventory-report.pdf');
  
  doc.pipe(res);
  
  doc.fontSize(20).text('Inventory Report', { align: 'center' });
  doc.moveDown();
  
  doc.fontSize(14).text('Summary:', { underline: true });
  doc.fontSize(12).text(`Total Products: ${products.length}`);
  doc.text(`Total Value: ₹${products.reduce((sum, p) => sum + (p.currentStock * p.plannedRate), 0).toLocaleString('en-IN')}`);
  doc.moveDown();
  
  doc.fontSize(14).text('Product Details:', { underline: true });
  doc.moveDown();
  
  products.forEach(product => {
    doc.fontSize(12).text(`${product.itemName} (${product.itemCode})`, { bold: true });
    doc.text(`  Category: ${product.category}`);
    doc.text(`  Current Stock: ${product.currentStock} ${product.unit}`);
    doc.text(`  Unit Price: ₹${product.plannedRate}`);
    doc.text(`  Total Value: ₹${(product.currentStock * product.plannedRate).toLocaleString('en-IN')}`);
    doc.moveDown();
  });
  
  doc.end();
}

function generatePDFReorderReport(res, reorderPredictions) {
  const doc = new PDFDocument();
  
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=reorder-report.pdf');
  
  doc.pipe(res);
  
  doc.fontSize(20).text('Reorder Prediction Report', { align: 'center' });
  doc.moveDown();
  
  doc.fontSize(14).text('Summary:', { underline: true });
  doc.fontSize(12).text(`Items Needing Reorder: ${reorderPredictions.length}`);
  doc.text(`Urgent: ${reorderPredictions.filter(p => p.urgencyLevel === 'urgent').length}`);
  doc.text(`High Priority: ${reorderPredictions.filter(p => p.urgencyLevel === 'high').length}`);
  doc.moveDown();
  
  doc.fontSize(14).text('Reorder Details:', { underline: true });
  doc.moveDown();
  
  reorderPredictions.forEach(prediction => {
    doc.fontSize(12).text(`${prediction.itemName} (${prediction.itemCode})`, { bold: true });
    doc.text(`  Current Stock: ${prediction.currentStock}`);
    doc.text(`  Reorder Level: ${prediction.reorderLevel}`);
    doc.text(`  Suggested Order Qty: ${prediction.reorderQuantity}`);
    doc.text(`  Urgency: ${prediction.urgencyLevel.toUpperCase()}`);
    doc.text(`  Supplier: ${prediction.supplierName}`);
    doc.moveDown();
  });
  
  doc.end();
}

// Excel Generation Functions
function generateExcelVarianceReport(res, orders, startDate, endDate) {
  const data = [];
  
  orders.forEach(order => {
    order.items.forEach(item => {
      const plannedAmount = item.plannedQuantity * item.plannedRate;
      const actualAmount = (item.actualQuantity || 0) * (item.actualRate || 0);
      const variance = actualAmount - plannedAmount;
      
      data.push({
        'Order ID': order.orderId,
        'Order Date': order.orderDate.toLocaleDateString(),
        'Product': order.productName,
        'Item': item.product?.itemName || 'Unknown',
        'Planned Quantity': item.plannedQuantity,
        'Planned Rate': item.plannedRate,
        'Planned Amount': plannedAmount,
        'Actual Quantity': item.actualQuantity || 0,
        'Actual Rate': item.actualRate || 0,
        'Actual Amount': actualAmount,
        'Variance': variance,
        'Variance %': plannedAmount ? ((variance / plannedAmount) * 100).toFixed(2) : 0
      });
    });
  });
  
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Variance Report');
  
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=variance-report.xlsx');
  res.send(buffer);
}

function generateExcelInventoryReport(res, products) {
  const data = products.map(product => ({
    'Item Code': product.itemCode,
    'Item Name': product.itemName,
    'Category': product.category,
    'Unit': product.unit,
    'Current Stock': product.currentStock,
    'Minimum Stock': product.minimumStock,
    'Planned Rate': product.plannedRate,
    'Total Value': product.currentStock * product.plannedRate,
    'Supplier': product.supplierName,
    'Daily Consumption': product.dailyConsumption,
    'Lead Time': product.leadTime
  }));
  
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Inventory Report');
  
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=inventory-report.xlsx');
  res.send(buffer);
}

function generateExcelReorderReport(res, reorderPredictions) {
  const data = reorderPredictions.map(prediction => ({
    'Item Code': prediction.itemCode,
    'Item Name': prediction.itemName,
    'Category': prediction.category,
    'Current Stock': prediction.currentStock,
    'Reorder Level': prediction.reorderLevel,
    'Suggested Order Qty': prediction.reorderQuantity,
    'Urgency Level': prediction.urgencyLevel,
    'Supplier': prediction.supplierName,
    'Daily Consumption': prediction.dailyConsumption,
    'Lead Time': prediction.leadTime,
    'Safety Stock': prediction.safetyStock
  }));
  
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Reorder Report');
  
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=reorder-report.xlsx');
  res.send(buffer);
}

module.exports = router;
