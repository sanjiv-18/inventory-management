import React, { createContext, useContext, useState, ReactNode } from 'react';
import DataProcessor, { 
  ProcessedData, 
  VarianceCalculation, 
  ReorderCalculation, 
  DashboardSummary 
} from '../utils/dataProcessor';

interface DataContextType {
  processedData: ProcessedData | null;
  varianceData: VarianceCalculation[];
  reorderData: ReorderCalculation[];
  dashboardSummary: DashboardSummary | null;
  hasData: boolean;
  setProcessedData: (data: ProcessedData) => void;
  clearData: () => void;
  refreshData: () => void;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

interface DataProviderProps {
  children: ReactNode;
}

export const DataProvider: React.FC<DataProviderProps> = ({ children }) => {
  const [processedData, setProcessedDataState] = useState<ProcessedData | null>(null);
  const [varianceData, setVarianceData] = useState<VarianceCalculation[]>([]);
  const [reorderData, setReorderData] = useState<ReorderCalculation[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);

  // Generate sample data on mount for demo purposes
  React.useEffect(() => {
    if (!processedData && varianceData.length === 0) {
      generateSampleData();
    }
  }, []);

  const generateSampleData = () => {
    const sampleData = {
      headers: ['itemName', 'plannedQty', 'plannedRate', 'actualQty', 'actualRate', 'currentStock', 'dailyConsumption', 'leadTime', 'safetyStock'],
      rows: [
        { itemName: 'Steel Plates', plannedQty: 100, plannedRate: 50, actualQty: 95, actualRate: 52, currentStock: 500, dailyConsumption: 20, leadTime: 7, safetyStock: 50 },
        { itemName: 'Aluminum Sheets', plannedQty: 200, plannedRate: 25, actualQty: 210, actualRate: 24, currentStock: 800, dailyConsumption: 15, leadTime: 5, safetyStock: 30 },
        { itemName: 'Copper Wire', plannedQty: 150, plannedRate: 80, actualQty: 140, actualRate: 85, currentStock: 300, dailyConsumption: 10, leadTime: 10, safetyStock: 40 },
        { itemName: 'Plastic Components', plannedQty: 500, plannedRate: 5, actualQty: 480, actualRate: 6, currentStock: 2000, dailyConsumption: 50, leadTime: 3, safetyStock: 20 },
        { itemName: 'Electronic Chips', plannedQty: 1000, plannedRate: 10, actualQty: 950, actualRate: 12, currentStock: 5000, dailyConsumption: 100, leadTime: 14, safetyStock: 100 },
        { itemName: 'Rubber Seals', plannedQty: 300, plannedRate: 15, actualQty: 320, actualRate: 14, currentStock: 900, dailyConsumption: 25, leadTime: 7, safetyStock: 35 },
        { itemName: 'Glass Panels', plannedQty: 50, plannedRate: 100, actualQty: 48, actualRate: 105, currentStock: 150, dailyConsumption: 5, leadTime: 21, safetyStock: 25 },
        { itemName: 'Battery Packs', plannedQty: 200, plannedRate: 75, actualQty: 190, actualRate: 78, currentStock: 600, dailyConsumption: 30, leadTime: 14, safetyStock: 60 }
      ]
    };

    const processedSampleData = {
      headers: sampleData.headers,
      rows: sampleData.rows,
      fileName: 'sample-data.csv',
      uploadDate: new Date().toISOString(),
      rowCount: sampleData.rows.length,
      summary: {
        totalRows: sampleData.rows.length,
        validRows: sampleData.rows.length,
        invalidRows: 0,
        errors: [],
        warnings: []
      }
    };

    setProcessedData(processedSampleData);
    
    // Process the data to generate calculations
    const columnMapping = DataProcessor.detectColumns(processedSampleData.headers);
    const mappedData = DataProcessor.mapDataToStandardFormat(processedSampleData.rows, columnMapping);
    
    const variance = DataProcessor.calculateVariance(mappedData);
    const reorder = DataProcessor.calculateReorderPredictions(mappedData);
    const summary = DataProcessor.generateDashboardSummary(variance, reorder);
    
    setVarianceData(variance);
    setReorderData(reorder);
    setDashboardSummary(summary);
  };

  const setProcessedData = (data: ProcessedData) => {
    setProcessedDataState(data);
    
    // Process the data to generate calculations
    const columnMapping = DataProcessor.detectColumns(data.headers);
    const mappedData = DataProcessor.mapDataToStandardFormat(data.rows, columnMapping);
    
    const variance = DataProcessor.calculateVariance(mappedData);
    const reorder = DataProcessor.calculateReorderPredictions(mappedData);
    const summary = DataProcessor.generateDashboardSummary(variance, reorder);
    
    setVarianceData(variance);
    setReorderData(reorder);
    setDashboardSummary(summary);
  };

  const clearData = () => {
    setProcessedDataState(null);
    setVarianceData([]);
    setReorderData([]);
    setDashboardSummary(null);
  };

  const refreshData = () => {
    if (processedData) {
      setProcessedData(processedData);
    }
  };

  const hasData = !!processedData && processedData.summary.validRows > 0;

  return (
    <DataContext.Provider
      value={{
        processedData,
        varianceData,
        reorderData,
        dashboardSummary,
        hasData,
        setProcessedData,
        clearData,
        refreshData
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = (): DataContextType => {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};

export default DataContext;
