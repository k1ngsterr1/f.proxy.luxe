import { connection } from "next/server";
import { getResidentGatewayIp } from "@/shared/server/resident-gateway";
import ProxyPage from "./proxy-page";

interface PageProps {
  searchParams: Promise<{ type?: string | string[] }>;
}

export default async function Page({ searchParams }: PageProps) {
  await connection();
  const { type } = await searchParams;
  const initialProxyType = type === "resident" || type === "ipv6" ? type : "isp";

  return (
    <ProxyPage
      key={initialProxyType}
      initialProxyType={initialProxyType}
      residentGatewayIp={await getResidentGatewayIp()}
    />
  );
}
