import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Page from "./page";
import ProxyPage from "./proxy-page";

const mocks = vi.hoisted(() => ({
  prolongProxy: vi.fn(),
  packageActive: false,
  residentLists: [] as Array<Record<string, unknown>>,
}));

vi.mock("next-intl", () => ({
  useLocale: () => "ru",
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/link", () => ({
  default: ({ children, href }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/server", () => ({
  connection: vi.fn(),
}));

vi.mock("@/shared/server/resident-gateway", () => ({
  getResidentGatewayIp: async () => "192.0.2.42",
}));

vi.mock("@/shared/utils/use-is-mobile", () => ({
  useIsMobile: () => false,
}));

vi.mock("@/entities/user/api/hooks/use-get-user.query", () => ({
  useGetUser: () => ({ data: { balance: 100, isVerified: true } }),
}));

vi.mock("@/entities/proxy/hooks/queries/use-get-all-proxies.queries", () => {
  const emptyResponse = {
    status: "success",
    data: { items: [] },
  };
  const residentResponse = {
    status: "success",
    data: {
      items: [
        {
          id: "resident-package-1",
          ip: "",
          type: "resident",
          ports: [],
          protocol: "",
          port_socks: 0,
          port_http: 0,
          geo: [],
          login: "",
          password: "",
          package_items: [],
          package_list: mocks.residentLists,
          package_info: {
            package_key: "resident-package-key",
            get is_active() {
              return mocks.packageActive;
            },
            traffic_limit: 10 * 1073741824,
            traffic_usage: 0,
            rotation: 60,
            expired_at: { date: "2026-11-18" },
          },
          order_number: "NS_resident-order",
          order_id: "provider-order-1",
          orderId: "app-order-1",
          date_end: "2026-11-18",
          tariff: "10 Gb",
          prolong_price: 21,
        },
      ],
    },
  };

  return {
    useProxyList: (type: string) => ({
      data: type === "resident" ? residentResponse : emptyResponse,
      isLoading: false,
      isError: false,
      error: null,
    }),
  };
});

vi.mock(
  "@/entities/residental-proxy/api/hooks/mutations/use-update-list-resident.mutation",
  () => ({
    useUpdateProxy: () => ({ updateProxy: vi.fn(), isUpdating: false }),
  }),
);

vi.mock(
  "@/entities/residental-proxy/api/hooks/mutations/use-delete-resident-proxy.mutation",
  () => ({
    useDeleteProxy: () => ({ deleteProxy: vi.fn() }),
  }),
);

vi.mock(
  "@/entities/residental-proxy/api/hooks/mutations/use-prolong-proxy.mutatuion",
  () => ({
    useProlongProxy: () => ({
      prolongProxy: mocks.prolongProxy,
      isProlonging: false,
      reset: vi.fn(),
    }),
  }),
);

vi.mock("@/shared/store/use-popup.store", () => ({
  usePopupStore: () => ({ openPopup: vi.fn() }),
}));

vi.mock("@/features/traffic-bar/traffic-bar", () => ({
  TrafficBar: () => <div data-testid="traffic-bar" />,
}));

vi.mock(
  "@/features/residental-proxy-constructor/residental-proxy-constructor",
  () => ({
    ResidentProxyConstructor: ({ formId }: { formId: string }) => (
      <div id={formId}>
        <div data-testid="resident-constructor" />
      </div>
    ),
  }),
);

afterEach(() => {
  cleanup();
  mocks.packageActive = false;
  mocks.residentLists.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const gatewayIp = "192.0.2.42";

function openResidentList(residentGatewayIp: string | null = gatewayIp) {
  mocks.residentLists.push({
    id: 101,
    title: "Test list",
    login: "test-login",
    password: "test-password",
    geo: [{ country: "UA" }],
    export: { ports: 2, ext: "txt" },
    rotation: -1,
  });
  render(<ProxyPage residentGatewayIp={residentGatewayIp} />);
  fireEvent.click(screen.getByRole("button", { name: "RESIDENT" }));
}

describe("ProxyPage resident proxies", () => {
  it("opens the resident tab from the paid order link", async () => {
    render(await Page({ searchParams: Promise.resolve({ type: "resident" }) }));

    expect(await screen.findByTestId("resident-constructor")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "RESIDENT" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("takes a user with an active package and no lists to the list form", async () => {
    mocks.packageActive = true;
    render(<ProxyPage residentGatewayIp={gatewayIp} />);
    fireEvent.click(screen.getByRole("button", { name: "RESIDENT" }));

    const link = await screen.findByRole("link", { name: "createResidentList" });
    expect(screen.getByText("residentSetupTitle")).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "#resident-list-setup");
    expect(document.getElementById("resident-list-setup")).toContainElement(
      screen.getByTestId("resident-constructor"),
    );
  });

  it("shows the resolved gateway IPv4 address in the table", async () => {
    openResidentList();

    expect(await screen.findByText(gatewayIp)).toBeInTheDocument();
  });

  it.each([
    ["exportHttp", `test-login:test-password@${gatewayIp}:10000`],
    ["exportSocks", `socks5://test-login:test-password@${gatewayIp}:10000`],
  ])("uses the same gateway in %s", async (label, expectedLine) => {
    const createObjectURL = vi.fn((_file: Blob) => "blob:resident-export");
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = createObjectURL;
        static revokeObjectURL = vi.fn();
      },
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    openResidentList();
    await screen.findByText("test-login");

    fireEvent.click(screen.getByRole("button", { name: "export" }));
    fireEvent.click(screen.getByText(label));

    const [[file]] = createObjectURL.mock.calls;
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
    expect(content.split("\n")).toContain(expectedLine);
  });

  it("keeps the package accessible and disables downloads without an address", async () => {
    openResidentList(null);

    expect(await screen.findByText("gateway-unavailable")).toBeInTheDocument();
    expect(screen.getByLabelText("residentTariff")).toHaveValue("10 Gb");
    expect(screen.getByRole("button", { name: "export" })).toBeDisabled();
    expect(screen.getByTitle("table.buttons.downloadList")).toBeDisabled();
  });

  it("keeps package renewal functional when the provider returns no proxy lists", async () => {
    render(<ProxyPage residentGatewayIp={gatewayIp} />);

    fireEvent.click(screen.getByRole("button", { name: "RESIDENT" }));

    expect(
      await screen.findByLabelText("residentTariff"),
    ).toHaveValue("10 Gb");
    expect(screen.getByText("emptyTitle")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "prolongConfirm ($21.00)" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "prolongConfirm" }));

    await waitFor(() => {
      expect(mocks.prolongProxy).toHaveBeenCalledWith(
        {
          orderId: "app-order-1",
          type: "resident",
          id: "resident-package-key",
          periodId: "1m",
          tariff: "10 Gb",
        },
        expect.any(Object),
      );
    });
  });
});
