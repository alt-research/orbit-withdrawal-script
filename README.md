# Orbit Withdrawal Script

Execute withdrawals from Arbitrum Orbit chains (BoLD-compatible).

## Installation

```bash
npm install
```

## Usage

```bash
PRIVATE_KEY=<your_private_key> \
PARENT_RPC_URL=<sepolia_rpc_url> \
ORBIT_RPC_URL=<orbit_chain_rpc_url> \
OUTBOX_ADDRESS=<outbox_address> \
WITHDRAWAL_TX_HASH=<l2_withdrawal_tx_hash> \
ts-node execute_withdrawal_manual.ts
```

## Environment Variables

- **PRIVATE_KEY**: Your wallet private key (needs ETH on Sepolia for gas)
- **PARENT_RPC_URL**: Sepolia RPC endpoint
- **ORBIT_RPC_URL**: Your Orbit chain RPC endpoint
- **OUTBOX_ADDRESS**: The outbox contract address
- **WITHDRAWAL_TX_HASH**: Transaction hash from your L2 withdrawal

## Example

```bash
PRIVATE_KEY=0x... \
PARENT_RPC_URL=https://sepolia.infura.io/v3/YOUR_KEY \
ORBIT_RPC_URL=https://your-orbit-chain.rpc \
OUTBOX_ADDRESS=0xcA9cCBaCD9CBDF9eC342504880aC7db428fcEF10 \
WITHDRAWAL_TX_HASH=0xabc123... \
ts-node execute_withdrawal_manual.ts
```
