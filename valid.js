const receiptShare = require("./public/split");
function valid(e) {
  return (
    ["expense", "payment"].includes(e.kind) &&
    [0, 1].includes(e.payer) &&
    typeof e.title === "string" &&
    e.title.trim() &&
    e.title.length <= 100 &&
    Number.isInteger(e.amount) &&
    e.amount > 0 &&
    e.amount <= 99999999 &&
    ["half", "other", "custom", "receipt"].includes(e.split) &&
    (e.split !== "receipt" ||
      (e.kind === "expense" &&
        receiptShare(e.amount, e.payer, e.lines) === e.share)) &&
    Number.isInteger(e.share) &&
    e.share >= 0 &&
    e.share <= e.amount &&
    (e.kind === "payment" || e.split === "other"
      ? e.share === e.amount
      : e.split === "half"
        ? e.share === Math.floor(e.amount / 2)
        : true) &&
    /^\d{4}-\d\d-\d\d$/.test(e.date) &&
    Number.isFinite(Date.parse(e.date))
  );
}
module.exports = valid;
