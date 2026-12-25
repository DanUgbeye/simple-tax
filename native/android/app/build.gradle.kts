plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("app.cash.paparazzi")
}

android {
    namespace = "ng.simpletax.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "ng.simpletax.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.3.0"
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }

    System.getenv("ANDROID_KEYSTORE_FILE")?.let { path ->
        signingConfigs.create("release") {
            storeFile = file(path)
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias = "simpletax"
            keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Without a release key (docs/releasing.md) it's signed with this machine's debug key: it installs,
            // but can't update a copy signed with another key.
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }

    // The UniFFI bindings generated from the shared Rust core.
    sourceSets["main"].java.srcDir("../../ffi/bindings/kotlin")

    testOptions { unitTests.isReturnDefaultValues = true }
}

dependencies {
    val bom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(bom)
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.annotation:annotation:1.9.1")
    implementation("net.java.dev.jna:jna:5.15.0@aar")
    debugImplementation("androidx.compose.ui:ui-tooling")

    // Unit and screenshot tests run on this machine's JVM against the host build of the core.
    testImplementation("net.java.dev.jna:jna:5.15.0")
    testImplementation("junit:junit:4.13.2")
}

// Build the Rust core for each Android CPU before packaging (skip with -PskipCargo).
val cargoNdk by tasks.registering(Exec::class) {
    workingDir = file("../..")
    commandLine("cargo", "ndk", "-t", "arm64-v8a", "-t", "x86_64", "-P", "26", "-o", "android/app/src/main/jniLibs", "build", "--release", "-p", "simpletax-ffi")
}
val cargoHost by tasks.registering(Exec::class) {
    workingDir = file("../..")
    commandLine("cargo", "build", "--release", "-p", "simpletax-ffi")
}
if (!project.hasProperty("skipCargo")) {
    tasks.named("preBuild") { dependsOn(cargoNdk) }
    tasks.withType<Test>().configureEach { dependsOn(cargoHost) }
}
tasks.withType<Test>().configureEach {
    systemProperty("jna.library.path", file("../../target/release").absolutePath)
}
