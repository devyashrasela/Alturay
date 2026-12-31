import { baseApi } from './baseApi';

export const inventoryApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getStock: builder.query({
      query: ({ businessId, page = 1, limit = 20, search = '', warehouse_id } = {}) => {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
          search,
        });
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        return `/businesses/${businessId}/stock?${params.toString()}`;
      },
      providesTags: ['Stock'],
    }),
    getProductStock: builder.query({
      query: ({ businessId, productId }) =>
        `/businesses/${businessId}/stock/products/${productId}`,
      providesTags: ['Stock'],
    }),
    getWarehouseStock: builder.query({
      query: ({ businessId, warehouseId, page = 1, limit = 20, search = '' }) => {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
          search,
        });
        return `/businesses/${businessId}/stock/warehouses/${warehouseId}?${params.toString()}`;
      },
      providesTags: ['Stock'],
    }),
    recordOpeningStock: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/stock/opening`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'InventoryReport'],
    }),
    recordStockIn: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/stock/in`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'InventoryReport'],
    }),
    recordStockOut: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/stock/out`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'InventoryReport'],
    }),
    recordBulkStock: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/stock/bulk`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'InventoryReport'],
    }),
    recordStockAdjustment: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/stock/adjustments`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'InventoryReport'],
    }),
    getAdjustments: builder.query({
      query: ({ businessId, page = 1, limit = 20, warehouse_id, product_id } = {}) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        if (product_id) params.set('product_id', product_id);
        return `/businesses/${businessId}/stock/adjustments?${params.toString()}`;
      },
      providesTags: ['Stock'],
    }),
    getLowStock: builder.query({
      query: ({ businessId, warehouse_id, page = 1, limit = 20 } = {}) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        return `/businesses/${businessId}/inventory/low-stock?${params.toString()}`;
      },
      providesTags: ['Stock', 'InventoryReport'],
    }),
    getMovementHistory: builder.query({
      query: ({
        businessId,
        product_id,
        warehouse_id,
        movement_type,
        reference_doc_type,
        search,
        start_date,
        end_date,
        page = 1,
        limit = 20,
      } = {}) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (product_id) params.set('product_id', product_id);
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        if (movement_type) params.set('movement_type', movement_type);
        if (reference_doc_type) params.set('reference_doc_type', reference_doc_type);
        if (search) params.set('search', search);
        if (start_date) params.set('start_date', start_date);
        if (end_date) params.set('end_date', end_date);
        return `/businesses/${businessId}/inventory/movements?${params.toString()}`;
      },
      providesTags: ['Stock', 'InventoryReport'],
    }),
    getInventorySummary: builder.query({
      query: ({ businessId }) => `/businesses/${businessId}/inventory/summary`,
      providesTags: ['Stock', 'Warehouse', 'Transfer', 'InventoryReport'],
    }),
    getInventoryValuation: builder.query({
      query: ({ businessId, warehouse_id } = {}) => {
        const params = new URLSearchParams();
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        const qs = params.toString();
        return `/businesses/${businessId}/inventory/valuation${qs ? `?${qs}` : ''}`;
      },
      providesTags: ['Stock', 'InventoryReport'],
    }),
  }),
});

export const {
  useGetStockQuery,
  useGetProductStockQuery,
  useGetWarehouseStockQuery,
  useRecordOpeningStockMutation,
  useRecordStockInMutation,
  useRecordStockOutMutation,
  useRecordBulkStockMutation,
  useRecordStockAdjustmentMutation,
  useGetAdjustmentsQuery,
  useGetLowStockQuery,
  useGetMovementHistoryQuery,
  useGetInventorySummaryQuery,
  useGetInventoryValuationQuery,
} = inventoryApi;
