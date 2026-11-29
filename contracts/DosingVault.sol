// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IQorePQC {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool valid);
}

/// @notice Post-quantum guarded smart-account spending rules for synthetic insulin dosing.
/// @dev Diana exposes ML-DSA-87 verification at 0x0A01. The contract is intentionally
/// narrow: the signed message is abi.encodePacked(units), while the vault enforces the
/// scoped per-dose and daily windows on-chain.
contract DosingVault {
    IQorePQC private constant PQC_VERIFY = IQorePQC(0x0000000000000000000000000000000000000a01);

    string public patientId;
    uint256 public maxSingleDose;
    uint256 public dailyLimit;
    uint256 public dosesToday;
    bool public isPaused;
    bytes public authorizedClinicianPubKey;
    address public immutable agent;

    event DoseAdministered(address indexed caller, uint256 units, uint256 totalToday);
    event AgentVeto(address indexed agent);
    event VaultUnpaused(address indexed caller);

    error InvalidMLDSASignature();
    error SingleDoseLimitExceeded();
    error DailyLimitExceeded();
    error VaultPaused();
    error OnlyAgent();

    constructor(
        string memory patientId_,
        uint256 maxSingleDose_,
        uint256 dailyLimit_,
        bytes memory authorizedClinicianPubKey_,
        address agent_
    ) {
        require(maxSingleDose_ > 0 && dailyLimit_ >= maxSingleDose_, "invalid limits");
        require(authorizedClinicianPubKey_.length == 2592, "ML-DSA-87 key required");
        require(agent_ != address(0), "agent required");
        patientId = patientId_;
        maxSingleDose = maxSingleDose_;
        dailyLimit = dailyLimit_;
        authorizedClinicianPubKey = authorizedClinicianPubKey_;
        agent = agent_;
    }

    function administerDose(uint256 units, bytes calldata signature) external {
        if (isPaused) revert VaultPaused();
        if (units > maxSingleDose) revert SingleDoseLimitExceeded();
        if (dosesToday + units > dailyLimit) revert DailyLimitExceeded();

        bytes memory message = abi.encodePacked(units);
        if (!PQC_VERIFY.pqcVerify(authorizedClinicianPubKey, signature, message)) {
            revert InvalidMLDSASignature();
        }

        dosesToday += units;
        emit DoseAdministered(msg.sender, units, dosesToday);
    }

    function triggerAgentVeto() external {
        if (msg.sender != agent) revert OnlyAgent();
        isPaused = true;
        emit AgentVeto(msg.sender);
    }

    function unpause() external {
        if (msg.sender != agent) revert OnlyAgent();
        isPaused = false;
        emit VaultUnpaused(msg.sender);
    }
}
