const formatter = new Intl.NumberFormat('en-US');

export function CoinAmount({ amount, className = '' }: { amount: number; className?: string }) {
  return (
    <span className={`coin-amount ${className}`}>
      <img
        className="coin-icon"
        src="/brand/coins.png"
        width={18}
        height={18}
        alt=""
        aria-hidden="true"
      />
      <span>
        {formatter.format(amount)}
        <span className="sr-only"> Coins</span>
      </span>
    </span>
  );
}
