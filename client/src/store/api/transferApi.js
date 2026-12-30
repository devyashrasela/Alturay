import { baseApi } from './baseApi';

export const transferApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTransfers: builder.query({
      query: ({ businessId, page = 1, limit = 20, status, warehouse_id } = {}) => {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (status) params.set('status', status);
        if (warehouse_id) params.set('warehouse_id', warehouse_id);
        return `/businesses/${businessId}/transfers?${params.toString()}`;
      },
      providesTags: ['Transfer'],
    }),
    getTransfer: builder.query({
      query: ({ businessId, transferId }) =>
        `/businesses/${businessId}/transfers/${transferId}`,
      providesTags: ['Transfer'],
    }),
    createTransfer: builder.mutation({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/transfers`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Transfer', 'Stock', 'InventoryReport'],
    }),
    dispatchTransfer: builder.mutation({
      query: ({ businessId, transferId }) => ({
        url: `/businesses/${businessId}/transfers/${transferId}/dispatch`,
        method: 'POST',
      }),
      invalidatesTags: ['Transfer', 'Stock', 'InventoryReport'],
    }),
    receiveTransfer: builder.mutation({
      query: ({ businessId, transferId, ...body }) => ({
        url: `/businesses/${businessId}/transfers/${transferId}/receive`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Transfer', 'Stock', 'InventoryReport'],
    }),
    cancelTransfer: builder.mutation({
      query: ({ businessId, transferId, reason }) => ({
        url: `/businesses/${businessId}/transfers/${transferId}/cancel`,
        method: 'POST',
        body: reason ? { reason } : {},
      }),
      invalidatesTags: ['Transfer', 'Stock', 'InventoryReport'],
    }),
    resolveTransferDiscrepancy: builder.mutation({
      query: ({ businessId, transferId, reason }) => ({
        url: `/businesses/${businessId}/transfers/${transferId}/discrepancy`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: ['Transfer', 'Stock', 'InventoryReport'],
    }),
  }),
});

export const {
  useGetTransfersQuery,
  useGetTransferQuery,
  useCreateTransferMutation,
  useDispatchTransferMutation,
  useReceiveTransferMutation,
  useCancelTransferMutation,
  useResolveTransferDiscrepancyMutation,
} = transferApi;
