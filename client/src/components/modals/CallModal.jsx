import React, { useContext, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../Avatar";
import { AuthContext } from "../../../context/AuthContext";
import { ChatContext } from "../../../context/ChatContext";
import { formatDuration } from "../../lib/utils";

const ICE_SERVERS = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const CallModal = () => {
    const { socket } = useContext(AuthContext);
    const { incomingCall, setIncomingCall, activeCall, setActiveCall } = useContext(ChatContext);

    const [status, setStatus] = useState("idle"); // calling | connected | ended
    const [muted, setMuted] = useState(false);
    const [cameraOff, setCameraOff] = useState(false);
    const [elapsed, setElapsed] = useState(0);

    const pcRef = useRef(null);
    const localStreamRef = useRef(null);
    const localVideoRef = useRef(null);
    const remoteVideoRef = useRef(null);
    const timerRef = useRef(null);

    const cleanup = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        if (pcRef.current) {
            pcRef.current.close();
            pcRef.current = null;
        }
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
        }
        setMuted(false);
        setCameraOff(false);
        setElapsed(0);
        setStatus("idle");
    };

    const endCall = (notify = true) => {
        if (notify && activeCall && socket) {
            socket.emit("call:end", { toUserId: activeCall.peerId });
        }
        cleanup();
        setActiveCall(null);
    };

    const startPeerConnection = async (peerId, callType, remoteOffer = null) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: callType === "video",
            });
            localStreamRef.current = stream;
            if (localVideoRef.current) localVideoRef.current.srcObject = stream;

            const pc = new RTCPeerConnection(ICE_SERVERS);
            pcRef.current = pc;

            stream.getTracks().forEach((track) => pc.addTrack(track, stream));

            pc.ontrack = (e) => {
                if (remoteVideoRef.current && e.streams[0]) {
                    remoteVideoRef.current.srcObject = e.streams[0];
                }
            };

            pc.onicecandidate = (e) => {
                if (e.candidate && socket) {
                    socket.emit("call:ice-candidate", { toUserId: peerId, candidate: e.candidate });
                }
            };

            pc.onconnectionstatechange = () => {
                if (pc.connectionState === "connected") {
                    setStatus("connected");
                    if (!timerRef.current) {
                        timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
                    }
                } else if (["failed", "disconnected", "closed"].includes(pc.connectionState)) {
                    endCall(false);
                }
            };

            if (remoteOffer) {
                await pc.setRemoteDescription(new RTCSessionDescription(remoteOffer));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                socket.emit("call:answer", { toUserId: peerId, answer });
                setStatus("connected");
                timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
            } else {
                setStatus("calling");
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.emit("call:offer", { toUserId: peerId, offer, callType });
            }
        } catch (err) {
            toast.error(err?.message?.includes("Permission") ? "Microphone/camera permission denied" : "Could not start call");
            endCall(true);
        }
    };

    useEffect(() => {
        if (!activeCall || !socket) return;
        if (activeCall.direction === "outgoing") {
            startPeerConnection(activeCall.peerId, activeCall.callType, null);
        } else if (activeCall.direction === "incoming" && activeCall.offer) {
            startPeerConnection(activeCall.peerId, activeCall.callType, activeCall.offer);
        }
        return () => cleanup();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeCall?.peerId, activeCall?.direction]);

    useEffect(() => {
        if (!socket) return;
        const onAnswered = async ({ answer }) => {
            if (pcRef.current) {
                await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
                setStatus("connected");
                if (!timerRef.current) {
                    timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
                }
            }
        };
        const onIce = async ({ candidate }) => {
            if (pcRef.current && candidate) {
                await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
            }
        };
        const onRejected = () => {
            toast("Call declined");
            endCall(false);
        };
        const onEnded = () => {
            toast("Call ended");
            endCall(false);
        };

        socket.on("call:answered", onAnswered);
        socket.on("call:ice-candidate", onIce);
        socket.on("call:rejected", onRejected);
        socket.on("call:ended", onEnded);

        return () => {
            socket.off("call:answered", onAnswered);
            socket.off("call:ice-candidate", onIce);
            socket.off("call:rejected", onRejected);
            socket.off("call:ended", onEnded);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [socket, activeCall]);

    const acceptIncoming = () => {
        if (!incomingCall) return;
        setActiveCall({
            peerId: incomingCall.fromUserId,
            peerName: incomingCall.fromName,
            peerAvatar: incomingCall.fromAvatar,
            callType: incomingCall.callType,
            direction: "incoming",
            offer: incomingCall.offer,
        });
        setIncomingCall(null);
    };

    const declineIncoming = () => {
        if (incomingCall && socket) {
            socket.emit("call:reject", { toUserId: incomingCall.fromUserId });
        }
        setIncomingCall(null);
    };

    const toggleMute = () => {
        if (!localStreamRef.current) return;
        const next = !muted;
        localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
        setMuted(next);
    };

    const toggleCam = () => {
        if (!localStreamRef.current) return;
        const next = !cameraOff;
        localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = !next));
        setCameraOff(next);
    };

    // Incoming ring banner
    if (incomingCall && !activeCall) {
        return (
            <div className="fixed top-5 right-5 z-50 w-80 rounded-2xl border surface-border p-4 animate-pop" style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}>
                <div className="flex items-center gap-3">
                    <Avatar src={incomingCall.fromAvatar} name={incomingCall.fromName} size="md" online />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{incomingCall.fromName}</p>
                        <p className="text-xs text-emerald-400">
                            Incoming {incomingCall.callType === "video" ? "video" : "voice"} call...
                        </p>
                    </div>
                </div>
                <div className="flex gap-2 mt-4">
                    <button
                        onClick={declineIncoming}
                        className="flex-1 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                        <PhoneOff className="w-3.5 h-3.5" /> Decline
                    </button>
                    <button
                        onClick={acceptIncoming}
                        className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                        <Phone className="w-3.5 h-3.5" /> Accept
                    </button>
                </div>
            </div>
        );
    }

    if (!activeCall) return null;

    return (
        <div className="fixed inset-0 z-50 bg-[#0d0d0d]/95 backdrop-blur-lg flex flex-col items-center justify-center p-6 text-white">
            <div className="relative w-full max-w-2xl aspect-video rounded-3xl overflow-hidden bg-[#161616] border border-white/10 flex items-center justify-center">
                {activeCall.callType === "video" ? (
                    <>
                        <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                        <video
                            ref={localVideoRef}
                            autoPlay
                            muted
                            playsInline
                            className="absolute bottom-4 right-4 w-36 aspect-video rounded-xl object-cover border border-white/20 shadow-lg"
                        />
                    </>
                ) : (
                    <audio ref={remoteVideoRef} autoPlay />
                )}

                {activeCall.callType !== "video" && (
                    <div className="flex flex-col items-center gap-4">
                        <Avatar src={activeCall.peerAvatar} name={activeCall.peerName} size="2xl" />
                        <h3 className="text-2xl font-semibold">{activeCall.peerName}</h3>
                        <p className="text-sm text-slate-400">
                            {status === "connected" ? formatDuration(elapsed) : "Calling..."}
                        </p>
                    </div>
                )}

                {activeCall.callType === "video" && (
                    <div className="absolute top-4 left-4 bg-black/45 px-3 py-1.5 rounded-full text-xs">
                        {activeCall.peerName} · {status === "connected" ? formatDuration(elapsed) : "Calling..."}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-4 mt-8">
                <button
                    onClick={toggleMute}
                    className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                        muted ? "bg-rose-500/80 text-white" : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                    title={muted ? "Unmute" : "Mute"}
                >
                    {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                {activeCall.callType === "video" && (
                    <button
                        onClick={toggleCam}
                        className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                            cameraOff ? "bg-rose-500/80 text-white" : "bg-white/15 hover:bg-white/25 text-white"
                        }`}
                        title={cameraOff ? "Turn camera on" : "Turn camera off"}
                    >
                        {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                    </button>
                )}
                <button
                    onClick={() => endCall(true)}
                    className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center transition cursor-pointer shadow-lg"
                    title="End call"
                >
                    <PhoneOff className="w-6 h-6" />
                </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-4">
                Peer-to-peer WebRTC signaling (requires TURN server across strict corporate NATs).
            </p>
        </div>
    );
};

export default CallModal;
