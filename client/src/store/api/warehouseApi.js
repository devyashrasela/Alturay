import { baseApi } from './baseApi';

export const warehouseApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWarehouses: builder.query({
      query: ({ businessId, page = 1, limit = 20, search = '', is_active, all = false }) => {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
          search,
        });
        if (all) params.set('all', 'true');
        if (is_active !== undefined && is_active !== '') {
          params.set('is_active', String(is_active));
        }
        return `/businesses/${businessId}/warehouses?${params.toString()}`;
      },
      providesTags: ['Warehouse'],
    }),
    createWarehouse: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/warehouses`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Warehouse', 'InventoryReport'],
    }),
    updateWarehouse: builder.mutation({
      query: ({ businessId, warehouseId, ...body }) => ({
        url: `/businesses/${businessId}/warehouses/${warehouseId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Warehouse', 'Stock', 'InventoryReport'],
    }),
    activateWarehouse: builder.mutation({
      query: ({ businessId, warehouseId }) => ({
        url: `/businesses/${businessId}/warehouses/${warehouseId}/activate`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Warehouse', 'InventoryReport'],
    }),
    deactivateWarehouse: builder.mutation({
      query: ({ businessId, warehouseId }) => ({
        url: `/businesses/${businessId}/warehouses/${warehouseId}/deactivate`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Warehouse', 'InventoryReport'],
    }),
    setDefaultWarehouse: builder.mutation({
      query: ({ businessId, warehouseId }) => ({
        url: `/businesses/${businessId}/warehouses/${warehouseId}/set-default`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Warehouse', 'InventoryReport'],
    }),
    deleteWarehouse: builder.mutation({
      query: ({ businessId, warehouseId }) => ({
        url: `/businesses/${businessId}/warehouses/${warehouseId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Warehouse', 'InventoryReport'],
    }),
  }),
});

export const {
  useGetWarehousesQuery,
  useCreateWarehouseMutation,
  useUpdateWarehouseMutation,
  useActivateWarehouseMutation,
  useDeactivateWarehouseMutation,
  useSetDefaultWarehouseMutation,
  useDeleteWarehouseMutation,
} = warehouseApi;
