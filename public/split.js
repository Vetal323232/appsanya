// Share owed by the person who didn't pay. Unlisted purchases are shared.
function receiptShare(amount, payer, lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 300) return NaN;
  const personal = [0, 0];
  let listed = 0;
  for (const line of lines) {
    if (
      !line ||
      typeof line.title !== "string" ||
      !line.title.trim() ||
      line.title.length > 100 ||
      !Number.isInteger(line.amount) ||
      line.amount <= 0 ||
      ![0, 1, 2].includes(line.owner)
    )
      return NaN;
    listed += line.amount;
    if (line.owner !== 2) personal[line.owner] += line.amount;
  }
  if (listed > amount) return NaN;
  return (
    personal[1 - payer] + Math.floor((amount - personal[0] - personal[1]) / 2)
  );
}
if (typeof module !== "undefined") module.exports = receiptShare;
