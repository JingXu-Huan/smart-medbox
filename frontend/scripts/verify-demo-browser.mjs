import { chromium } from "playwright";
import { setTimeout as pause } from "node:timers/promises";

const url = process.env.DEMO_WEB_URL ?? "http://127.0.0.1:8088";
const browser = await chromium.launch({
  ...(process.env.DEMO_CHROMIUM_PATH
    ? { executablePath: process.env.DEMO_CHROMIUM_PATH }
    : {}),
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(url);
  await page.getByLabel("设备令牌").fill(process.env.DEMO_DEVICE_TOKEN);
  await page.getByRole("button", { name: "连接模拟药盒" }).click();
  await page.getByText("设备已订阅计划").waitFor();
  await page.getByLabel("操作员令牌").fill(process.env.DEMO_ADMIN_TOKEN);
  await page.getByLabel("模拟目标仓").selectOption("4");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "下发模拟计划" }).click();
  await page
    .getByText("模拟任务到点：请打开 4 号仓后确认取药。")
    .waitFor({ timeout: 25000 });
  await page.getByRole("button", { name: "打开药仓" }).click();
  await page.getByRole("button", { name: "确认取药" }).click();
  await page.getByText("Broker 已接收；是否入账请刷新后台记录。").waitFor();
  for (let attempt = 0; attempt < 8; attempt++) {
    await page.getByRole("button", { name: "刷新后台记录" }).click();
    // The browser's test is the second synthetic slice in CI. Require the most recent record.
    const latest = page
      .getByRole("list", { name: "服务端记录" })
      .getByRole("listitem")
      .first();
    try {
      await latest
        .getByText(/4 号仓 · 已记录取药确认/)
        .waitFor({ timeout: 1000 });
      break;
    } catch (error) {
      if (attempt === 7) throw error;
      await pause(200);
    }
  }
  console.log(
    "PASS: Chromium UI plan controls → timed slot 4 → open → confirm → records.",
  );
} finally {
  await browser.close();
}
