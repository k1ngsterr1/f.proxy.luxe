import { connection } from "next/server";
import { getResidentGatewayIp } from "@/shared/server/resident-gateway";
import ProxyPage from "./proxy-page";

export default async function Page() {
  await connection();
  return <ProxyPage residentGatewayIp={await getResidentGatewayIp()} />;
}
