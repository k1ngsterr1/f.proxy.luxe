import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import OrderDetailPage from "./page";

const navigate = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "pending-resident-order" }),
  useRouter: () => ({ push: navigate }),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/entities/orders/hooks/queries/use-get-order-details.query", () => ({
  useGetOrderDetails: () => ({
    data: {
      id: "pending-resident-order",
      type: "resident",
      status: "PENDING",
      createdAt: "2026-12-09",
      periodDays: "30",
      tariff: "1 Gb",
      totalPrice: 2.4,
    },
  }),
}));

vi.mock("@/entities/user/api/hooks/use-get-user.query", () => ({
  useGetUser: () => ({ data: { balance: 10 } }),
}));

vi.mock("@/entities/orders/hooks/mutation/use-finish-order.mutation", () => ({
  useFinishOrder: () => ({
    mutate: (_payload: unknown, { onSuccess }: { onSuccess(): void }) =>
      onSuccess(),
    isPending: false,
  }),
}));

vi.mock("@/entities/orders/hooks/mutation/use-delete-order.mutation", () => ({
  useDeleteOrder: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/entities/orders/hooks/mutation/use-check-coupong.mutation", () => ({
  useCheckCouponValidity: () => ({ mutate: vi.fn(), isPending: false }),
}));

afterEach(cleanup);

it("opens the purchased tab and invalidates any cached empty list", () => {
  const queryClient = new QueryClient();
  const emptyResult = { status: "success", data: { items: [] } };
  const residentKey = ["proxyList", "resident"];
  const ispKey = ["proxyList", "isp"];
  queryClient.setQueryData(residentKey, emptyResult);
  queryClient.setQueryData(ispKey, emptyResult);
  render(
    <QueryClientProvider client={queryClient}>
      <OrderDetailPage />
    </QueryClientProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: "buttons.pay" }));

  expect(navigate).toHaveBeenCalledWith(
    "/personal-account/proxy?type=resident",
  );
  expect(queryClient.getQueryState(residentKey)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(ispKey)?.isInvalidated).toBe(false);
});
