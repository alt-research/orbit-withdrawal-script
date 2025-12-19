#!/usr/bin/env ts-node
import { ethers } from 'ethers';

async function main() {
  const privateKey = process.env.PRIVATE_KEY!;
  const parentRpcUrl = process.env.PARENT_RPC_URL!;
  const orbitRpcUrl = process.env.ORBIT_RPC_URL!;
  const outboxAddress = process.env.OUTBOX_ADDRESS!;
  const withdrawalTxHash = process.env.WITHDRAWAL_TX_HASH!;

  console.log('🔍 Executing Orbit chain withdrawal...\n');

  const parentProvider = new ethers.providers.JsonRpcProvider(parentRpcUrl);
  const orbitProvider = new ethers.providers.JsonRpcProvider(orbitRpcUrl);
  const wallet = new ethers.Wallet(privateKey, parentProvider);

  console.log(`Wallet: ${wallet.address}`);
  console.log(`Withdrawal TX: ${withdrawalTxHash}\n`);

  // Get withdrawal transaction receipt
  const receipt = await orbitProvider.getTransactionReceipt(withdrawalTxHash);
  if (!receipt) {
    throw new Error('Withdrawal transaction not found');
  }

  console.log(`✓ Found withdrawal in L2 block ${receipt.blockNumber}\n`);

  // Parse L2ToL1Tx event from ArbSys
  const arbSysInterface = new ethers.utils.Interface([
    'event L2ToL1Tx(address caller, address indexed destination, uint256 indexed hash, uint256 indexed position, uint256 arbBlockNum, uint256 ethBlockNum, uint256 timestamp, uint256 callvalue, bytes data)'
  ]);

  const l2ToL1Event = receipt.logs
    .filter(log => log.address.toLowerCase() === '0x0000000000000000000000000000000000000064')
    .map(log => {
      try {
        return arbSysInterface.parseLog(log);
      } catch {
        return null;
      }
    })
    .filter(e => e !== null)[0];

  if (!l2ToL1Event) {
    throw new Error('No L2ToL1Tx event found');
  }

  const position = l2ToL1Event.args.position.toNumber();
  const l2Sender = l2ToL1Event.args.caller;
  const destAddr = l2ToL1Event.args.destination;
  const arbBlockNum = l2ToL1Event.args.arbBlockNum.toNumber();
  const ethBlockNum = l2ToL1Event.args.ethBlockNum.toNumber();
  const timestamp = l2ToL1Event.args.timestamp.toNumber();
  const callvalue = l2ToL1Event.args.callvalue;
  const data = l2ToL1Event.args.data;

  console.log('📋 Withdrawal details:');
  console.log(`   Position: ${position}`);
  console.log(`   L2 Block: ${arbBlockNum}`);
  console.log(`   L1 Block: ${ethBlockNum}`);
  console.log(`   From: ${l2Sender}`);
  console.log(`   To: ${destAddr}`);
  console.log(`   Value: ${ethers.utils.formatEther(callvalue)} ETH\n`);

  // Generate proof using NodeInterface
  console.log('🔧 Generating withdrawal proof...\n');

  const nodeInterface = new ethers.Contract(
    '0x00000000000000000000000000000000000000C8',
    ['function constructOutboxProof(uint64 size, uint64 leaf) external view returns (bytes32 send, bytes32 root, bytes32[] memory proof)'],
    orbitProvider
  );

  // Try different batch sizes to find the correct proof structure
  // The size parameter represents the number of messages in the batch
  let proofResult = null;
  for (let size = 1; size <= 10; size++) {
    try {
      console.log(`Trying size=${size}, leaf=${position}...`);
      const result = await nodeInterface.constructOutboxProof(size, position);
      console.log(`✓ Success with size=${size}!`);
      proofResult = {
        send: result.send,
        root: result.root,
        proof: result.proof,
        size
      };
      break;
    } catch (error: any) {
      console.log(`   ✗ size=${size} failed: ${error.message.substring(0, 60)}`);
    }
  }

  if (!proofResult) {
    throw new Error('Could not generate proof with any size');
  }

  console.log(`\n✓ Generated proof with size=${proofResult.size}:`);
  console.log(`   Send: ${proofResult.send}`);
  console.log(`   Root: ${proofResult.root}`);
  console.log(`   Proof elements: ${proofResult.proof.length}`);
  proofResult.proof.forEach((p: string, i: number) => {
    console.log(`     [${i}]: ${p}`);
  });

  // Execute the withdrawal on the parent chain
  console.log('\n🚀 Executing withdrawal on parent chain...\n');

  const outbox = new ethers.Contract(
    outboxAddress,
    [
      'function executeTransaction(bytes32[] calldata proof, uint256 index, address l2Sender, address to, uint256 l2Block, uint256 l1Block, uint256 l2Timestamp, uint256 value, bytes calldata data) external'
    ],
    wallet
  );

  const tx = await outbox.executeTransaction(
    proofResult.proof,
    position,
    l2Sender,
    destAddr,
    arbBlockNum,
    ethBlockNum,
    timestamp,
    callvalue,
    data,
    {
      gasLimit: 2000000  // Generous gas limit
    }
  );

  console.log(`   Transaction sent: ${tx.hash}`);
  console.log('   Waiting for confirmation...\n');

  const execReceipt = await tx.wait();
  console.log(`✅ Withdrawal executed successfully!`);
  console.log(`   Block: ${execReceipt.blockNumber}`);
  console.log(`   Gas used: ${execReceipt.gasUsed.toString()}\n`);
}

main().catch(error => {
  console.error('\n❌ Error:', error.message);
  if (error.stack) {
    console.error('\nStack:', error.stack);
  }
  process.exit(1);
});
