const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const Product = require('../models/Product');
const Order = require('../models/Order');
const router = express.Router();

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 // 10MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only Excel and CSV files are allowed.'), false);
    }
  }
});

// Upload products
router.post('/products', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    const results = {
      total: data.length,
      success: 0,
      failed: 0,
      errors: []
    };

    for (let i = 0; i < data.length; i++) {
      try {
        const row = data[i];
        
        // Map Excel columns to database fields
        const productData = {
          itemCode: row['Item Code'] || row['itemCode'] || row['SKU'],
          itemName: row['Item Name'] || row['itemName'],
          category: row['Category'] || row['category'],
          unit: row['Unit'] || row['unit'],
          plannedQuantity: parseFloat(row['Planned Quantity'] || row['plannedQuantity']) || 0,
          plannedRate: parseFloat(row['Planned Rate'] || row['plannedRate']) || 0,
          currentStock: parseFloat(row['Current Stock'] || row['currentStock']) || 0,
          minimumStock: parseFloat(row['Minimum Stock'] || row['minimumStock']) || 0,
          dailyConsumption: parseFloat(row['Daily Consumption'] || row['dailyConsumption']) || 1,
          leadTime: parseInt(row['Lead Time'] || row['leadTime']) || 7,
          safetyStock: parseFloat(row['Safety Stock'] || row['safetyStock']) || 0,
          supplierName: row['Supplier Name'] || row['supplierName'],
          supplierContact: row['Supplier Contact'] || row['supplierContact'],
          description: row['Description'] || row['description'],
          createdBy: req.user?.userId || 'system'
        };

        // Validate required fields
        if (!productData.itemCode || !productData.itemName || !productData.category) {
          results.failed++;
          results.errors.push({
            row: i + 2, // +2 because Excel rows are 1-indexed and header is row 1
            error: 'Missing required fields: Item Code, Item Name, or Category'
          });
          continue;
        }

        // Check if product already exists
        const existingProduct = await Product.findOne({ itemCode: productData.itemCode });
        
        if (existingProduct) {
          // Update existing product
          await Product.findByIdAndUpdate(existingProduct._id, productData);
        } else {
          // Create new product
          const product = new Product(productData);
          await product.save();
        }

        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          row: i + 2,
          error: error.message
        });
      }
    }

    res.json({
      message: 'Product upload completed',
      results
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Upload orders
router.post('/orders', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    const results = {
      total: data.length,
      success: 0,
      failed: 0,
      errors: []
    };

    for (let i = 0; i < data.length; i++) {
      try {
        const row = data[i];
        
        const orderData = {
          orderId: row['Order ID'] || row['orderId'],
          productName: row['Product Name'] || row['productName'],
          orderDate: new Date(row['Order Date'] || row['orderDate']),
          expectedDeliveryDate: row['Expected Delivery Date'] || row['expectedDeliveryDate'] ? 
            new Date(row['Expected Delivery Date'] || row['expectedDeliveryDate']) : null,
          status: row['Status'] || row['status'] || 'planned',
          notes: row['Notes'] || row['notes'],
          createdBy: req.user?.userId || 'system'
        };

        // Process items (assuming items are in nested format or separate columns)
        const items = [];
        let itemIndex = 0;
        
        while (row[`Item ${itemIndex + 1}`] || row[`item${itemIndex + 1}`]) {
          const item = {
            product: null, // Will need to lookup product by item code
            plannedQuantity: parseFloat(row[`Item ${itemIndex + 1} Planned Qty`] || row[`item${itemIndex + 1}PlannedQuantity`]) || 0,
            plannedRate: parseFloat(row[`Item ${itemIndex + 1} Planned Rate`] || row[`item${itemIndex + 1}PlannedRate`]) || 0,
            actualQuantity: parseFloat(row[`Item ${itemIndex + 1} Actual Qty`] || row[`item${itemIndex + 1}ActualQuantity`]) || 0,
            actualRate: parseFloat(row[`Item ${itemIndex + 1} Actual Rate`] || row[`item${itemIndex + 1}ActualRate`]) || 0
          };
          
          // Find product by item code if provided
          const itemCode = row[`Item ${itemIndex + 1} Code`] || row[`item${itemIndex + 1}Code`];
          if (itemCode) {
            const product = await Product.findOne({ itemCode });
            item.product = product?._id;
          }
          
          items.push(item);
          itemIndex++;
        }
        
        orderData.items = items;

        if (!orderData.orderId || !orderData.productName) {
          results.failed++;
          results.errors.push({
            row: i + 2,
            error: 'Missing required fields: Order ID or Product Name'
          });
          continue;
        }

        const order = new Order(orderData);
        await order.save();

        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          row: i + 2,
          error: error.message
        });
      }
    }

    res.json({
      message: 'Order upload completed',
      results
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get upload template
router.get('/template/:type', async (req, res) => {
  try {
    const { type } = req.params;
    
    let templateData = [];
    
    if (type === 'products') {
      templateData = [
        {
          'Item Code': 'ITEM001',
          'Item Name': 'Sample Product',
          'Category': 'Raw Material',
          'Unit': 'KG',
          'Planned Quantity': 1000,
          'Planned Rate': 250,
          'Current Stock': 500,
          'Minimum Stock': 100,
          'Daily Consumption': 50,
          'Lead Time': 7,
          'Safety Stock': 200,
          'Supplier Name': 'ABC Supplies',
          'Supplier Contact': 'contact@abc.com',
          'Description': 'Sample product description'
        }
      ];
    } else if (type === 'orders') {
      templateData = [
        {
          'Order ID': 'ORD001',
          'Product Name': 'Sample Order',
          'Order Date': new Date().toISOString().split('T')[0],
          'Expected Delivery Date': new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          'Status': 'planned',
          'Notes': 'Sample order notes'
        }
      ];
    } else {
      return res.status(400).json({ message: 'Invalid template type' });
    }
    
    const worksheet = XLSX.utils.json_to_sheet(templateData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
    
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${type}-template.xlsx`);
    res.send(buffer);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
