import React, { useContext, useState } from "react";
import Sidebar from "../components/Sidebar";
import ChatContainer from "../components/ChatContainer";
import RightSidebar from "../components/RightSidebar";
import CreateGroupModal from "../components/modals/CreateGroupModal";
import CallModal from "../components/modals/CallModal";
import { ChatContext } from "../../context/ChatContext";

const HomePage = () => {
    const { selectedChat } = useContext(ChatContext);
    const [showInfo, setShowInfo] = useState(false);
    const [showCreateGroup, setShowCreateGroup] = useState(false);

    const gridCols = selectedChat
        ? showInfo
            ? "md:grid-cols-[310px_1fr] lg:grid-cols-[320px_1fr_310px]"
            : "md:grid-cols-[310px_1fr] lg:grid-cols-[330px_1fr]"
        : "md:grid-cols-[330px_1fr]";

    return (
        <div
            className="w-full h-screen overflow-hidden relative"
            style={{ backgroundColor: "var(--bg-app)" }}
        >
            <div className={`h-full grid grid-cols-1 ${gridCols} relative`}>
                <Sidebar onOpenCreateGroup={() => setShowCreateGroup(true)} />
                <ChatContainer
                    showInfo={showInfo}
                    onToggleInfo={() => setShowInfo((v) => !v)}
                />
                <RightSidebar
                    open={showInfo && Boolean(selectedChat)}
                    onClose={() => setShowInfo(false)}
                />
            </div>

            {showCreateGroup && (
                <CreateGroupModal onClose={() => setShowCreateGroup(false)} />
            )}
            <CallModal />
        </div>
    );
};

export default HomePage;
