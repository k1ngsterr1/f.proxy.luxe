"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2 } from "lucide-react";
import ProxyList, {
  type Proxy as ProxyListProxy,
} from "@/entities/proxy/ui/proxy-list/proxy-list";
import { useProxyList } from "@/entities/proxy/hooks/queries/use-get-all-proxies.queries";
import type { Proxy as ApiProxy } from "@/entities/proxy/api/get/get-all-proxies.api";
import { AlertMessage } from "@/shared/ui/alert";
import Link from "next/link";
import { useGetUser } from "@/entities/user/api/hooks/use-get-user.query";
import { useIsMobile } from "@/shared/utils/use-is-mobile";
import { useTranslations } from "next-intl";
import { TrafficBar } from "@/features/traffic-bar/traffic-bar";
import { ResidentProxyConstructor } from "@/features/residental-proxy-constructor/residental-proxy-constructor";
import { useUpdateProxy } from "@/entities/residental-proxy/api/hooks/mutations/use-update-list-resident.mutation";

const PROXY_TABS = ["isp", "ipv6", "resident"] as const;
const RESIDENT_LIST_SETUP_ID = "resident-list-setup";
type ProxyType = (typeof PROXY_TABS)[number];

interface ProxyPageProps {
  initialProxyType?: ProxyType;
  residentGatewayIp: string | null;
}

export default function ProxyPage({
  initialProxyType = "isp",
  residentGatewayIp,
}: ProxyPageProps) {
  const i18n = useTranslations();
  const t = useTranslations("personal-proxy");
  const [proxyType, setProxyType] = useState(initialProxyType);
  const [package_key, setPackage_key] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [allProxies, setAllProxies] = useState<any[]>([]);
  const [selectedProxies, setSelectedProxies] = useState<string[]>([]);

  const { updateProxy, isUpdating } = useUpdateProxy();

  // Handle proxy edit with the correct parameters
  const handleEditProxy = (proxy: any) => {
    // Extract the numeric listId from the proxy.id
    const listId = Number.parseInt(proxy.id, 10);

    if (isNaN(listId)) {
      console.error("Invalid proxy ID:", proxy.id);
      return;
    }

    updateProxy({
      listId: listId,
      title: proxy.title,
      rotation: proxy.rotation,
      packageKey: proxy.package_key,
    });
  };

  const { data } = useGetUser();
  const { data: proxies, isLoading, isError, error } = useProxyList(proxyType);
  const rawResidentPackage =
    proxyType === "resident" ? proxies?.data?.items?.[0] : undefined;
  const residentSetupHref =
    rawResidentPackage?.package_info?.is_active === true &&
    !proxies?.data?.items?.some((item) => item.package_list?.length)
      ? `#${RESIDENT_LIST_SETUP_ID}`
      : undefined;
  const residentPackage: ProxyListProxy | undefined = rawResidentPackage
    ? {
        id:
          rawResidentPackage.id ||
          String(
            rawResidentPackage.orderId ||
              rawResidentPackage.order_id ||
              rawResidentPackage.package_info?.package_key ||
              "resident-package",
          ),
        ip: residentGatewayIp ?? "",
        type: "resident",
        ports: rawResidentPackage.ports || [],
        protocol: rawResidentPackage.protocol || "",
        port_http: rawResidentPackage.port_http,
        port_socks: rawResidentPackage.port_socks,
        country: rawResidentPackage.geo?.[0]?.country || "",
        login: rawResidentPackage.login || "",
        password: rawResidentPackage.password || "",
        package_list: [],
        order_number: rawResidentPackage.order_number || "",
        order_id: String(rawResidentPackage.order_id || ""),
        orderId: String(rawResidentPackage.orderId || ""),
        package_key: rawResidentPackage.package_info?.package_key,
        date_end:
          rawResidentPackage.date_end ||
          rawResidentPackage.package_info?.expired_at?.date ||
          "",
        tariff: rawResidentPackage.tariff,
        prolong_price: rawResidentPackage.prolong_price,
      }
    : undefined;

  // Calculate total traffic limit and find max expiry date
  const trafficData =
    proxies?.data?.items && proxies.data.items.length > 0
      ? {
          totalBandwidthGB:
            proxies.data.items.reduce((sum, item) => {
              // Sum up all traffic limits
              return sum + (Number(item.package_info?.traffic_limit) || 0);
            }, 0) / 1073741824, // Convert bytes to GB
          usedBandwidthMB:
            //@ts-ignore
            Number(proxies.data.items[0].package_info?.traffic_usage) / 1048576, // Convert bytes to MB
          // Determine rotation type based on package_info.rotation
          rotationType:
            proxies.data.items[0].package_info?.rotation === -1
              ? "sticky"
              : ("rotating" as const),
          // Use the actual rotation value from package_info
          rotationInterval: proxies.data.items[0].package_info?.rotation || 60,
          autoRenewal: true,
          expiryDate:
            proxies.data.items
              .reduce((maxDate, item) => {
                // Find the maximum expiry date
                if (!item.package_info?.expired_at?.date) return maxDate;
                const currentDate = new Date(item.package_info.expired_at.date);
                return !maxDate || currentDate > maxDate
                  ? currentDate
                  : maxDate;
              }, null as Date | null)
              ?.toISOString()
              .split("T")[0] || "",
        }
      : null;

  useEffect(() => {
    const packageInfo = proxies?.data?.items?.[0]?.package_info;
    if (packageInfo?.package_key) {
      setPackage_key(packageInfo.package_key);
    } else {
      setPackage_key(null);
    }
  }, [proxies]);

  // Process proxies into a flat list
  useEffect(() => {
    if (proxies?.data?.items && Array.isArray(proxies.data.items)) {
      const flatProxies: any[] = [];

      proxies.data.items.forEach((item: ApiProxy) => {
        // For IPv6 and ISP proxies, use orderId; for resident proxies, use order_id
        const orderId = item.orderId || item.order_id || "unknown";

        if (proxyType === "resident") {
          item.package_list?.forEach((pkg) => {
            flatProxies.push({
              id: pkg.id.toString(),
              ip: residentGatewayIp ?? "",
              type: proxyType,
              ports:
                pkg.export.ports >= 3
                  ? `10000,...,${10000 + pkg.export.ports - 1}`
                  : Array.from(
                      { length: pkg.export.ports },
                      (_, i) => 10000 + i
                    ).join(","),
              protocol: "SOCKS5/HTTP",
              port_http: pkg.port_http ?? 0,
              port_socks: pkg.port_socks ?? 0,
              export: pkg.export,
              country: pkg.geo?.[0]?.country || "",
              login: pkg.login,
              password: pkg.password,
              title: pkg.title,
              package_list: item.package_list || [],
              package_key: item.package_info.package_key,
              rotation: pkg.rotation,
              order_id: orderId,
              orderId: item.orderId, // Keep both for compatibility
              order_number: item.order_number || "",
              tariff: item.tariff,
              prolong_price: item.prolong_price,
              //@ts-ignore
              can_prolong: item.can_prolong || false,
              //@ts-ignore
              date_end:
                item.date_end || item.package_info?.expired_at?.date || "",
            });
          });
        } else {
          flatProxies.push({
            ...item,
            type: proxyType,
            login: item.login || "",
            password: item.password || "",
            order_id: item.order_id,
            orderId: item.orderId,
            order_number: item.order_number || "",
            //@ts-ignore
            can_prolong: item.can_prolong || false,
            //@ts-ignore
            date_end: item.date_end || "",
          });
        }
      });

      setAllProxies(flatProxies);
    }
  }, [proxies, proxyType, residentGatewayIp]);

  // Handle selecting a single proxy - will select all with same order_id
  const handleSelectProxy = useCallback(
    (proxy: any) => {
      // If it’s an ISP proxy — just toggle the single ID
      if (proxyType === "isp") {
        setSelectedProxies((prev) =>
          prev.includes(proxy.id)
            ? prev.filter((id) => id !== proxy.id)
            : [...prev, proxy.id]
        );
        // We don’t care about orderIds here
        return;
      }

      // If it’s IPv6 — group by order_id as before
      if (proxyType === "ipv6") {
        const orderId = proxy.order_id;
        const idsInGroup = allProxies
          .filter((p) => p.order_id === orderId)
          .map((p) => p.id);

        if (selectedProxies.includes(proxy.id)) {
          // Deselect whole group
          setSelectedProxies((prev) =>
            prev.filter((id) => !idsInGroup.includes(id))
          );
          setSelectedOrderIds((prev) => prev.filter((oid) => oid !== orderId));
        } else {
          // Select whole group
          setSelectedProxies((prev) => [
            ...prev,
            ...idsInGroup.filter((id) => !prev.includes(id)),
          ]);
          setSelectedOrderIds((prev) =>
            prev.includes(orderId) ? prev : [...prev, orderId]
          );
        }
        return;
      }

      // (You can add resident or other types here if needed)
    },
    [proxyType, allProxies, selectedProxies, selectedOrderIds]
  );

  // Handle bulk prolonging of selected proxies
  const handleBulkProlong = () => {
    // Implementation for bulk prolonging would go here
    console.log("Prolonging proxies with order IDs:", selectedOrderIds);
    console.log("Selected proxy IDs:", selectedProxies);
    // Reset selection after action
    setSelectedOrderIds([]);
    setSelectedProxies([]);
  };

  // Handle select all functionality - simplified to work directly with proxy IDs
  const handleSelectAll = useCallback(() => {
    console.log("handleSelectAll called");
    console.log("Current selected proxies:", selectedProxies);
    console.log("All proxies count:", allProxies.length);

    // Check if all proxies are currently selected
    const allSelected =
      allProxies.length > 0 && selectedProxies.length === allProxies.length;

    if (allSelected) {
      console.log("All proxies are selected, deselecting all");
      // Deselect all
      setSelectedProxies([]);
      setSelectedOrderIds([]);
    } else {
      console.log("Not all proxies are selected, selecting all");
      // Select all
      const allProxyIds = allProxies.map((p) => p.id);
      const allOrderIds = [
        ...new Set(allProxies.map((p) => p.order_id).filter(Boolean)),
      ];

      setSelectedProxies(allProxyIds);
      setSelectedOrderIds(allOrderIds);
    }
  }, [allProxies, selectedProxies]);

  const containerPadding = "0px";
  const containerWidth = isMobile ? "100%" : "100%";
  const titleFontSize = isMobile ? "20px" : "32px";
  const buttonPadding = isMobile ? "8px 10px" : "10px 20px";
  const buttonFontSize = isMobile ? "12px" : "14px";
  const tabsGap = isMobile ? "4px" : "10px";
  const tabsMarginBottom = isMobile ? "16px" : "20px";
  const alertMarginBottom = isMobile ? "16px" : "24px";
  const contentPadding = isMobile ? "12px" : "24px";
  const marginTop = isMobile ? "60px" : "0";

  return (
    <div
      style={{
        width: containerWidth,
        padding: containerPadding,
        marginTop: marginTop,
        maxWidth: "none",
        minWidth: 0,
        margin: 0,
        backgroundColor: "#000000",
        boxSizing: "border-box",
      }}
    >
      <title>{i18n("personalProxy.title")}</title>
      {data?.isVerified === false && (
        <div style={{ marginBottom: alertMarginBottom }}>
          <AlertMessage type="warning" isEmail message={t("verify-email")} />
        </div>
      )}
      <div
        style={{
          display: "flex",
          width: "100%",
          flexDirection: isMobile ? "column" : "row",
          justifyContent: "space-between",
          alignItems: isMobile ? "flex-start" : "center",
          marginBottom: isMobile ? "16px" : "24px",
          gap: isMobile ? "12px" : "0",
        }}
      >
        <h1
          style={{
            fontSize: titleFontSize,
            margin: 0,
            color: "#FFFFFF",
            fontWeight: "bold",
          }}
        >
          {t("title")}
        </h1>
        <Link
          href="/personal-account"
          style={{
            padding: "8px 16px",
            backgroundColor: "#f3d675",
            borderRadius: "4px",
            fontSize: buttonFontSize,
            color: "#000000",
            textDecoration: "none",
            textAlign: "center",
            display: "inline-block",
          }}
        >
          {t("add-funds")}
        </Link>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: isMobile ? "space-between" : "center",
          gap: tabsGap,
          marginBottom: tabsMarginBottom,
          flexWrap: isMobile ? "wrap" : "nowrap",
        }}
      >
        {PROXY_TABS.map((type) => (
          <button
            key={type}
            aria-pressed={proxyType === type}
            onClick={() => setProxyType(type)}
            style={{
              padding: buttonPadding,
              backgroundColor:
                proxyType === type ? "#f3d675" : "rgba(243, 214, 117, 0.2)",
              borderRadius: "4px",
              color: proxyType === type ? "#000000" : "#f3d675",
              fontSize: buttonFontSize,
              fontWeight: "bold",
              cursor: "pointer",
              border: "none",
              transition: "background 0.2s",
              flex: isMobile ? "1 0 30%" : "0 1 auto",
              minWidth: isMobile ? "auto" : "100px",
            }}
          >
            {type.toUpperCase()}
          </button>
        ))}
      </div>
      {proxyType === "resident" && trafficData && package_key && (
        <div style={{ marginBottom: isMobile ? "16px" : "24px" }}>
          <TrafficBar
            totalBandwidthGB={trafficData.totalBandwidthGB}
            usedBandwidthMB={trafficData.usedBandwidthMB}
            rotationType={trafficData.rotationType as "sticky" | "rotating"}
            rotationInterval={trafficData.rotationInterval}
            autoRenewal={trafficData.autoRenewal}
            expiryDate={trafficData.expiryDate}
            package_key={package_key}
          />
        </div>
      )}

      {isLoading && (
        <div
          style={{
            backgroundColor: "rgba(243, 214, 117, 0.1)",
            padding: contentPadding,
            textAlign: "center",
            borderRadius: "4px",
            color: "#f3d675",
            fontSize: buttonFontSize,
            border: "1px solid rgba(243, 214, 117, 0.2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            marginBottom: isMobile ? "16px" : "24px",
          }}
        >
          <Loader2 size={isMobile ? 16 : 20} className="animate-spin" />
          {t("proxies-loading")}
        </div>
      )}

      {isError && (
        <div
          style={{
            backgroundColor: "rgba(255, 82, 82, 0.1)",
            padding: contentPadding,
            textAlign: "center",
            borderRadius: "4px",
            color: "#FF5252",
            fontSize: buttonFontSize,
            border: "1px solid rgba(255, 82, 82, 0.2)",
            marginBottom: isMobile ? "16px" : "24px",
          }}
        >
          {t("proxies-error")}: {error?.message || t("proxies-unknown-error")}
        </div>
      )}

      {!isLoading &&
        !isError &&
        proxyType === "resident" &&
        allProxies.length > 0 &&
        !residentGatewayIp && (
          <AlertMessage type="warning" message={t("gateway-unavailable")} />
        )}

      {!isLoading &&
      !isError &&
      (allProxies.length > 0 || residentPackage) ? (
        <div style={{ marginBottom: isMobile ? "16px" : "24px" }}>
          <div>
            <ProxyList
              proxies={allProxies}
              residentPackage={residentPackage}
              residentSetupHref={residentSetupHref}
              type={proxyType}
              onEdit={handleEditProxy}
              selectedProxies={selectedProxies}
              onSelectProxy={(proxyId) => {
                console.log(
                  "ProxyList onSelectProxy called with proxyId:",
                  proxyId
                );

                // Find the proxy object from the ID
                const proxy = allProxies.find((p) => p.id === proxyId);
                if (proxy) {
                  handleSelectProxy(proxy);
                } else {
                  console.error("Proxy not found with ID:", proxyId);
                }
              }}
              onSelectAll={handleSelectAll}
              onRenewalSuccess={(renewedIds) => {
                setSelectedProxies((previous) =>
                  previous.filter((id) => !renewedIds.includes(id))
                );
                setSelectedOrderIds([]);
              }}
            />
          </div>
        </div>
      ) : (
        !isLoading &&
        !isError && (
          <div
            style={{
              backgroundColor: "rgba(243, 214, 117, 0.1)",
              padding: contentPadding,
              textAlign: "center",
              borderRadius: "4px",
              color: "#f3d675",
              fontSize: buttonFontSize,
              border: "1px solid rgba(243, 214, 117, 0.2)",
              marginBottom: isMobile ? "16px" : "24px",
            }}
          >
            {t("empty")}
          </div>
        )
      )}

      {proxyType === "resident" && package_key && (
        <div>
          <ResidentProxyConstructor
            package_key={package_key}
            formId={RESIDENT_LIST_SETUP_ID}
          />
        </div>
      )}
    </div>
  );
}
