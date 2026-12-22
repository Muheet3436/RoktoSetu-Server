const userModel = require("../models/userModel");
const donationModel = require("../models/donationModel");
const fundingModel = require("../models/fundingModel");

// Role-aware dashboard aggregates. Kept identical to the previous inline route
// queries so counts, totals and status breakdowns never change.
async function dashboardStats(user) {
  const [
    totalUsers, totalDonors, activeDonors, blockedUsers,
    totalRequests, pending, inprogress, done, canceled,
    fundingAgg, fundingCount, byStatus, mine, myByStatusAgg, myAcceptedInProgress,
  ] = await Promise.all([
    userModel.countUsers({}),
    userModel.countUsers({ role: "donor" }),
    userModel.countUsers({ role: "donor", status: "active", isDisabled: { $ne: true } }),
    userModel.countUsers({ status: "blocked" }),
    donationModel.count({}),
    donationModel.count({ status: "pending" }),
    donationModel.count({ status: "inprogress" }),
    donationModel.count({ status: "done" }),
    donationModel.count({ status: "canceled" }),
    fundingModel.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: { $ifNull: ["$currency", "usd"] }, total: { $sum: "$amount" } } }]),
    fundingModel.countPaid(),
    donationModel.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    donationModel.count({ requesterEmail: user.email }),
    donationModel.aggregate([
      { $match: { requesterEmail: user.email } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    donationModel.count({ donorEmail: user.email, status: "inprogress" }),
  ]);
  const myByStatus = { pending: 0, inprogress: 0, done: 0, canceled: 0 };
  for (const row of myByStatusAgg) if (row._id in myByStatus) myByStatus[row._id] = row.count;
  const fundingByCurrency = { usd: 0, bdt: 0 };
  for (const row of fundingAgg) {
    const key = String(row._id || "usd").toLowerCase();
    if (key in fundingByCurrency) fundingByCurrency[key] = row.total || 0;
  }
  return {
    totalUsers, totalDonors, activeDonors, blockedUsers, totalRequests,
    totalFunding: fundingByCurrency.usd, totalFundingBdt: fundingByCurrency.bdt,
    totalFundingUsd: fundingByCurrency.usd, fundingCount,
    pending, inprogress, done, canceled, myRequests: mine, myByStatus, byStatus,
    myAcceptedInProgress,
  };
}

async function publicStats() {
  const [donors, requests, pending, fundingAgg] = await Promise.all([
    userModel.countUsers({ role: "donor", status: { $ne: "blocked" }, isDisabled: { $ne: true } }),
    donationModel.count({}),
    donationModel.count({ status: "pending" }),
    fundingModel.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: { $ifNull: ["$currency", "usd"] }, total: { $sum: "$amount" } } }]),
  ]);
  const fundingByCurrency = { usd: 0, bdt: 0 };
  for (const row of fundingAgg) {
    const key = String(row._id || "usd").toLowerCase();
    if (key in fundingByCurrency) fundingByCurrency[key] = row.total || 0;
  }
  return {
    totalDonors: donors,
    totalRequests: requests,
    pendingRequests: pending,
    totalFunding: fundingByCurrency.usd, totalFundingBdt: fundingByCurrency.bdt,
    totalFundingUsd: fundingByCurrency.usd,
  };
}

module.exports = { dashboardStats, publicStats };
