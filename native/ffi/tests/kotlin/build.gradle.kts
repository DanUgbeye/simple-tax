// Runs the generated Kotlin bindings against the real core on the JVM.
// cargo build -p simpletax-ffi && gradle run
plugins {
    kotlin("jvm") version "2.0.21"
    application
}

repositories { mavenCentral() }

dependencies { implementation("net.java.dev.jna:jna:5.15.0") }

kotlin { sourceSets["main"].kotlin.srcDir("../../bindings/kotlin") }

application { mainClass.set("SmokeKt") }

tasks.named<JavaExec>("run") {
    systemProperty("jna.library.path", file("../../../target/debug").absolutePath)
    jvmArgs("-Dstdout.encoding=UTF-8")
}
