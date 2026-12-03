# 智能药盒

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

用户确定：React、Three.js、Java + Spring Boot WebSocket、PostgreSQL、外部模型 API、Docker Compose。

## Users

居家老年用药人，及经有效授权、可以代办全部系统操作的监护人。首版以一人一台六仓药盒的模拟场景验证。

## Product Purpose

将已人工核对的医嘱转为可追溯计划，通过虚拟药盒验证执行、确认、异常处理和报表回顾。

## Operating Context

管理网页与 Web3D 仿真端。模拟处方、预置任务和测试账号；演示页面必须持续运行。实体设备后续接入相同协议。

## Capabilities and Constraints

首版范围 FE-01 至 FE-07，并纳入模拟称重、监护人留言与未确认异常；虚拟设备目标协议为 WebSocket。模型只抽取候选字段，发布必须经人工核对。自评、预取和实体样机为扩展。

## Brand Commitments

使用发起者提供的产品概念图：两排三列药仓、浅杏彩屏、四键、暖白定位灯。它是概念视觉而非实物验证证据。

## Evidence on Hand

两份既有课程需求文档、用户提供的架构与技术表和主题表、产品概念图。未提供真实用户研究、临床效果或完整系统实验结果。

## Product Principles

- 保留原文、版本、操作来源和更正历史。
- 人工核对与有效授权是业务前提。
- 设备动作与人工确认分开，异常等待核实。
- 仿真结果只说明仿真范围内的行为。

## Accessibility & Inclusion

大字、明确仓号、灯光和文本共同提示，主操作可由监护人代办。按键与网页支持键盘操作。
